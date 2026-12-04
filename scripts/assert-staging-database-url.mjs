#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// node scripts/assert-staging-database-url.mjs
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * @typedef {'empty-url' | 'empty-prefix' | 'invalid-url' | 'bad-scheme' | 'host-mismatch'} GuardReason
 */

/**
 * @typedef {{ readonly ok: true, readonly hostname: string } | { readonly ok: false, readonly reason: GuardReason }} GuardResult
 */

/**
 * @param {string} value
 * @returns {boolean}
 */
const isBlank = (value) => value.trim().length === 0;

/**
 * @param {string | undefined} url
 * @param {string | undefined} prefix
 * @returns {GuardResult}
 */
export function assertStagingDatabaseUrl(url, prefix) {
  if (typeof url !== 'string' || isBlank(url)) {
    return { ok: false, reason: 'empty-url' };
  }
  if (typeof prefix !== 'string' || isBlank(prefix)) {
    return { ok: false, reason: 'empty-prefix' };
  }

  /** @type {URL} */
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return { ok: false, reason: 'invalid-url' };
  }

  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    return { ok: false, reason: 'bad-scheme' };
  }
  if (!parsed.hostname.startsWith(prefix.trim())) {
    return { ok: false, reason: 'host-mismatch' };
  }
  return { ok: true, hostname: parsed.hostname };
}

const invokedAsCli = () => {
  const entry = process.argv[1];
  if (entry === undefined) return false;
  return path.resolve(entry) === fileURLToPath(import.meta.url);
};

if (invokedAsCli()) {
  const url = process.env.DATABASE_URL;
  if (typeof url === 'string' && url.length > 0) {
    process.stdout.write(`::add-mask::${url}\n`);
  }
  const result = assertStagingDatabaseUrl(
    url,
    process.env.STAGING_NEON_ENDPOINT,
  );
  if (!result.ok) {
    process.stderr.write(`${result.reason}\n`);
    process.exit(1);
  }
}
