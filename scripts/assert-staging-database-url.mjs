#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * @typedef {'empty-url' | 'empty-prefix' | 'untrimmed-url' | 'invalid-url' | 'bad-scheme' | 'host-mismatch'} GuardReason
 */

/**
 * @typedef {{
 *   readonly ok: true,
 *   readonly hostname: string,
 *   readonly hosts: readonly string[],
 *   readonly username: string,
 *   readonly password: string,
 * } | {
 *   readonly ok: false,
 *   readonly reason: GuardReason,
 *   readonly hostname: string,
 *   readonly hosts: readonly string[],
 *   readonly username: string,
 *   readonly password: string,
 * }} GuardResult
 */

const EMPTY_PARTS = {
  hostname: '',
  hosts: /** @type {readonly string[]} */ ([]),
  username: '',
  password: '',
};

/**
 * @param {string} value
 * @returns {boolean}
 */
const isBlank = (value) => value.trim().length === 0;

/**
 * @param {string} value
 * @returns {string}
 */
const decodeComponent = (value) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

/**
 * @param {string} hostname
 * @param {string} prefix
 * @returns {boolean}
 */
export function hostMatchesPrefix(hostname, prefix) {
  return hostname === prefix || hostname.startsWith(`${prefix}.`);
}

/**
 * @param {URL} parsed
 * @returns {string[]}
 */
const collectHosts = (parsed) => {
  /** @type {string[]} */
  const hosts = [];
  if (parsed.hostname.length > 0) {
    hosts.push(parsed.hostname);
  }
  for (const key of ['host', 'hostname']) {
    for (const value of parsed.searchParams.getAll(key)) {
      for (const part of value.split(',')) {
        const host = part.trim();
        if (host.length > 0) {
          hosts.push(host);
        }
      }
    }
  }
  return hosts;
};

/**
 * Hosts a database URL would use: the authority host, then any `host` or
 * `hostname` query values. Empty on a missing or unparseable URL.
 *
 * @param {string | undefined} url
 * @returns {readonly string[]}
 */
export function databaseUrlHosts(url) {
  if (typeof url !== 'string' || isBlank(url)) {
    return [];
  }
  try {
    return collectHosts(new URL(url));
  } catch {
    return [];
  }
}

/**
 * @param {string} reason
 * @param {typeof EMPTY_PARTS} parts
 * @returns {GuardResult}
 */
const fail = (reason, parts) => ({
  ok: false,
  reason: /** @type {GuardReason} */ (reason),
  ...parts,
});

/**
 * @param {string | undefined} url
 * @param {string | undefined} prefix
 * @returns {GuardResult}
 */
export function assertStagingDatabaseUrl(url, prefix) {
  if (typeof url !== 'string' || isBlank(url)) {
    return fail('empty-url', EMPTY_PARTS);
  }
  if (typeof prefix !== 'string' || isBlank(prefix)) {
    return fail('empty-prefix', EMPTY_PARTS);
  }
  if (url !== url.trim()) {
    return fail('untrimmed-url', EMPTY_PARTS);
  }

  /** @type {URL} */
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return fail('invalid-url', EMPTY_PARTS);
  }

  const parts = {
    hostname: parsed.hostname,
    hosts: collectHosts(parsed),
    username: decodeComponent(parsed.username),
    password: decodeComponent(parsed.password),
  };

  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    return fail('bad-scheme', parts);
  }

  const expected = prefix.trim();
  if (
    parts.hosts.length === 0 ||
    parts.hosts.some((host) => !hostMatchesPrefix(host, expected))
  ) {
    return fail('host-mismatch', parts);
  }

  return { ok: true, ...parts };
}

/**
 * @param {string} value
 * @returns {void}
 */
const writeMask = (value) => {
  if (value.length === 0) {
    return;
  }
  process.stdout.write(`::add-mask::${value}\n`);
};

const invokedAsCli = () => {
  const entry = process.argv[1];
  if (entry === undefined) return false;
  return path.resolve(entry) === fileURLToPath(import.meta.url);
};

if (invokedAsCli()) {
  const url = process.env.DATABASE_URL;
  if (typeof url === 'string' && url.length > 0) {
    writeMask(url);
  }
  const result = assertStagingDatabaseUrl(
    url,
    process.env.STAGING_NEON_ENDPOINT,
  );
  writeMask(result.password);
  writeMask(result.username);
  for (const host of result.hosts) {
    writeMask(host);
  }
  if (!result.ok) {
    process.stderr.write(`${result.reason}\n`);
    process.exit(1);
  }
}
