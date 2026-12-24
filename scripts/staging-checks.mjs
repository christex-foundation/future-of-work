#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from 'pg';

import {
  isLocalPostgresHost,
  pgAdapterConfig,
} from '../src/lib/server/pg-ssl.ts';
import { assertStagingDatabaseUrl } from './assert-staging-database-url.mjs';
import { isAllowedProtectionBypassHost } from './protection-bypass-host.ts';

const SLOTS = ['development', 'staging', 'preview', 'production'];
const SLOT_INDEX = { development: 0, staging: 1, preview: 2, production: 3 };
const NEED = { r: 'required', o: 'optional', f: 'forbidden' };
const CLASS = { p: 'public', s: 'secret' };
const BURST_PATH = '/api/og/get';
const BURST_COUNT = 61;
const FETCH_MS = 15_000;
const EXAMPLE_EMAIL = '%@example.com';
const QA_PREFIX = 'qa-%';
const PRIVY_TEST_EMAIL = 'test-%@privy.io';
const AGENT_EMAIL = 'agent+%@agents.christex.foundation';
const UNTITLED_PREFIX = 'untitled-%';
const SYNTHETIC_EMAILS = [EXAMPLE_EMAIL, PRIVY_TEST_EMAIL, AGENT_EMAIL];
const LOGIN_FIXTURE_EMAILS = [PRIVY_TEST_EMAIL, AGENT_EMAIL];
const ENV_EXAMPLE_NAME = /^\s*#?\s*([A-Z][A-Z0-9_]*)=/;
const ENV_NAME = /^[A-Z][A-Z0-9_]*$/;
const ECHO_MAX = 80;
const GITHUB_STAGING_NAMES = [
  'STAGING_DATABASE_URL_UNPOOLED',
  'STAGING_NEON_ENDPOINT',
];

const pass = (name, detail) => ({ name, status: 'pass', detail });
const fail = (name, detail) => ({ name, status: 'fail', detail });
const skip = (name, detail) => ({ name, status: 'skip', detail });
const header = (headers, name) => headers.get(name) ?? '';

export function redactText(text) {
  return text
    .replace(/[a-z][a-z0-9+.-]*:\/\/[^\s]+/gi, '[redacted]')
    .replace(/[A-Za-z0-9._%+-]+:[^@\s]+@/g, '[redacted]@');
}

export function clampRemoteText(text) {
  let out = '';
  for (let i = 0; i < text.length && out.length < ECHO_MAX; i += 1) {
    const code = text.charCodeAt(i);
    if (code >= 32 && code !== 127 && code !== 0x2028 && code !== 0x2029) {
      out += text[i];
    }
  }
  return out;
}

const urlHosts = (parsed) => {
  const hosts = parsed.hostname ? [parsed.hostname] : [];
  for (const key of ['host', 'hostname']) {
    for (const value of parsed.searchParams.getAll(key)) {
      for (const part of value.split(',')) {
        const host = part.trim();
        if (host) hosts.push(host);
      }
    }
  }
  return hosts;
};

export function assertScanDatabaseUrl(url, prefix) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return { ok: false, reason: 'invalid-url' };
  }
  const hosts = urlHosts(parsed);
  if (
    (parsed.protocol === 'postgres:' || parsed.protocol === 'postgresql:') &&
    hosts.length > 0 &&
    hosts.every((host) => isLocalPostgresHost(host))
  ) {
    return { ok: true };
  }
  const result = assertStagingDatabaseUrl(url, prefix);
  return result.ok ? { ok: true } : { ok: false, reason: result.reason };
}

export function parseNamedOrigin(raw, name) {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    return { ok: false, reason: `${name} unset` };
  }
  if (raw !== raw.trim()) {
    return { ok: false, reason: `${name} has surrounding space` };
  }
  try {
    const parsed = new URL(raw);
    if (parsed.username || parsed.password) {
      return { ok: false, reason: `${name} has userinfo` };
    }
    if (parsed.search || parsed.hash) {
      return { ok: false, reason: `${name} has query or hash` };
    }
    if (parsed.pathname !== '/' && parsed.pathname !== '') {
      return { ok: false, reason: `${name} has a path` };
    }
    const httpLocal =
      parsed.protocol === 'http:' &&
      (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost');
    if (parsed.protocol !== 'https:' && !httpLocal) {
      return { ok: false, reason: `${name} must be https` };
    }
    return { ok: true, origin: `${parsed.protocol}//${parsed.host}` };
  } catch {
    return { ok: false, reason: `${name} is not a URL` };
  }
}

export function parseStagingOrigin(raw) {
  return parseNamedOrigin(raw, 'STAGING_BASE_URL');
}

const splitHostList = (raw) => {
  if (typeof raw !== 'string') return [];
  return raw
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .filter((part) => part.length > 0);
};

export { isAllowedProtectionBypassHost };

const mayAttachProtectionBypass = (hostname) =>
  isAllowedProtectionBypassHost(
    hostname,
    splitHostList(process.env.PRODUCTION_HOST),
    splitHostList(process.env.STAGING_ALLOWED_HOSTS),
  );

export function joinOriginPath(origin, requestPath) {
  if (!requestPath.startsWith('/')) {
    throw new Error('path must be absolute');
  }
  return `${origin.replace(/\/+$/, '')}${requestPath}`;
}

export function parseEnvExampleNames(text) {
  const names = new Set();
  for (const line of text.split(/\r?\n/)) {
    const match = ENV_EXAMPLE_NAME.exec(line);
    if (match?.[1]) names.add(match[1]);
  }
  return [...names].sort();
}

export function parseNameList(text) {
  const names = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    if (!ENV_NAME.test(line)) {
      return { ok: false, reason: 'names-file has a non-name line' };
    }
    names.push(line);
  }
  return { ok: true, names };
}

const MATRIX_ROWS = [
  ['APP_ENV', 'p', 'rrrr'],
  ['NEXT_PUBLIC_SITE_URL', 'p', 'rror'],
  ['AGENT_EMAIL_DOMAIN', 'p', 'orrr'],
  ['DATABASE_URL', 's', 'rrrr'],
  ['DATABASE_URL_UNPOOLED', 's', 'rrrr'],
  ['NEXT_PUBLIC_PRIVY_APP_ID', 'p', 'rrrr'],
  ['PRIVY_APP_SECRET', 's', 'rrrr'],
  ['PRIVY_VERIFICATION_KEY', 's', 'rrrr'],
  ['STEP_UP_COOKIE_SECRET', 's', 'rrrr'],
  ['CLOUDINARY_API_KEY', 's', 'rrrr'],
  ['CLOUDINARY_CLOUD_NAME', 'p', 'rrrr'],
  ['CLOUDINARY_API_SECRET', 's', 'rrrr'],
  ['RESEND_API_KEY', 's', 'fffr'],
  ['NEXT_PUBLIC_RPC_URL', 'p', 'rrrr'],
  ['NEXT_PUBLIC_RPC_WS_URL', 'p', 'rrrr'],
  ['UPSTASH_REDIS_REST_URL', 's', 'oror'],
  ['UPSTASH_REDIS_REST_TOKEN', 's', 'oror'],
  ['TRUSTED_PROXY_IPS', 's', 'offf'],
  ['TRUSTED_PROXY_HEADER', 'p', 'offf'],
  ['FEEPAYER_PRIVATE_KEY', 's', 'offo'],
  ['NEXT_PUBLIC_FEEPAYER', 'p', 'oooo'],
  ['OPENROUTER_API_KEY', 's', 'oooo'],
  ['OPENROUTER_MODEL', 'p', 'oooo'],
  ['OPENROUTER_FALLBACK_MODEL', 'p', 'oooo'],
  ['SENTRY_DSN', 's', 'oooo'],
  ['JUPITER_API_KEY', 's', 'oooo'],
  ['SKIP_EMAIL_VALIDATION', 'p', 'ooof'],
  ['MAIL_CAPTURE', 'p', 'ooof'],
  ['MAIL_CAPTURE_SECRET', 's', 'ooof'],
  ['IS_LOCAL', 'p', 'offf'],
  ['SEED_ALLOW', 'p', 'ooff'],
  ['SEED_TALENT_SUBJECT', 's', 'foff'],
  ['SEED_SPONSOR_SUBJECT', 's', 'foff'],
  ['SEED_ADMIN_SUBJECT', 's', 'foff'],
  ['PRODUCTION_DATABASE_URL', 's', 'offf'],
  ['GIT_SHA', 'p', 'oooo'],
];

export function envRowsForSlot(slot) {
  const index = SLOT_INDEX[slot];
  return MATRIX_ROWS.map(([name, cls, needs]) => ({
    name,
    class: CLASS[cls],
    need: NEED[needs[index]],
  }));
}

export function inventoryNames() {
  return [...MATRIX_ROWS.map((row) => row[0]), ...GITHUB_STAGING_NAMES].sort();
}

export function diffEnvMatrix(rows, present) {
  const have = new Set(present);
  const missing = [];
  const forbidden = [];
  for (const row of rows) {
    if (row.need === 'required' && !have.has(row.name)) missing.push(row.name);
    if (row.need === 'forbidden' && have.has(row.name)) {
      forbidden.push(row.name);
    }
  }
  const expected = new Set(rows.map((row) => row.name));
  const extra = present.filter((name) => !expected.has(name)).sort();
  return { missing, extra, forbidden };
}

export function formatEnvMatrix(slot, source, present) {
  const lines = [`slot ${slot}`, `source ${source}`, 'names only'];
  if (source === 'github') {
    lines.push('required');
    for (const name of GITHUB_STAGING_NAMES) lines.push(`  ${name} secret`);
    if (present) {
      const missing = GITHUB_STAGING_NAMES.filter((n) => !present.includes(n));
      const extra = present
        .filter((n) => !GITHUB_STAGING_NAMES.includes(n))
        .sort();
      lines.push(`missing ${missing.join(' ') || 'none'}`);
      lines.push(`extra ${extra.join(' ') || 'none'}`);
    }
    return `${lines.join('\n')}\n`;
  }
  const rows = envRowsForSlot(slot);
  for (const need of ['required', 'optional', 'forbidden']) {
    lines.push(need);
    for (const row of rows) {
      if (row.need === need) lines.push(`  ${row.name} ${row.class}`);
    }
  }
  if (present) {
    const diff = diffEnvMatrix(rows, present);
    lines.push(`missing ${diff.missing.join(' ') || 'none'}`);
    lines.push(`forbidden-present ${diff.forbidden.join(' ') || 'none'}`);
    lines.push(`extra ${diff.extra.join(' ') || 'none'}`);
  }
  return `${lines.join('\n')}\n`;
}

export function evaluateEnvExample(exampleText) {
  const fromFile = parseEnvExampleNames(exampleText);
  const known = new Set(inventoryNames());
  const missing = fromFile.filter((name) => !known.has(name));
  if (missing.length)
    return fail('env-example', `unlisted ${missing.join(' ')}`);
  return pass('env-example', `names ${fromFile.length}`);
}

export const SMOKE_PATHS = ['/healthz', '/', '/robots.txt'];
export const HEADER_PATHS = ['/', '/healthz', '/assets/banner/banner.avif'];
const LISTING_PATH = '/earn/listing/qa-open-bounty';
const LISTING_TITLE = 'QA open bounty';

const jsonStatus = (text) => {
  try {
    const body = JSON.parse(text);
    return body && typeof body === 'object' && 'status' in body
      ? clampRemoteText(String(body.status))
      : '';
  } catch {
    return 'unreadable';
  }
};

const echoStatus = (status) => clampRemoteText(String(status));

export function evaluateSmoke(samples) {
  const healthz = samples['/healthz'];
  const home = samples['/'];
  const robots = samples['/robots.txt'];
  const cache = healthz
    ? clampRemoteText(header(healthz.headers, 'cache-control'))
    : '';
  return [
    !healthz
      ? fail('healthz', 'missing sample')
      : healthz.status === 200 &&
          jsonStatus(healthz.text) === 'ok' &&
          cache.includes('no-store')
        ? pass('healthz', '200 no-store')
        : fail(
            'healthz',
            `status ${echoStatus(healthz.status)} json ${jsonStatus(healthz.text)} cache ${cache || 'unset'}`,
          ),
    !home
      ? fail('home', 'missing sample')
      : home.status === 200
        ? pass('home', '200')
        : fail('home', `status ${echoStatus(home.status)}`),
    !robots
      ? fail('robots', 'missing sample')
      : robots.status === 200 && robots.text.includes('Disallow: /')
        ? pass('robots', 'disallow-all')
        : fail('robots', `status ${echoStatus(robots.status)}`),
  ];
}

export function extractHomeImageHref(html) {
  const og = extractOgImageHref(html);
  if (og) return og;
  const match =
    /https:\/\/res\.cloudinary\.com\/[^"'\\\s]+|\/_next\/image[^"'\\\s]*/.exec(
      html,
    );
  return match ? match[0] : undefined;
}

export function evaluateListing(sample) {
  if (!sample) return fail('listing', 'missing sample');
  if (sample.status !== 200) {
    return fail('listing', `status ${echoStatus(sample.status)}`);
  }
  if (!sample.text.includes(LISTING_TITLE)) {
    return fail('listing', 'missing title');
  }
  return pass('listing', '200');
}

export function evaluateImage(sample) {
  if (!sample) return fail('image', 'missing sample');
  if (sample.status !== 200) {
    return fail('image', `status ${echoStatus(sample.status)}`);
  }
  const type = clampRemoteText(header(sample.headers, 'content-type'))
    .split(';')[0]
    .trim()
    .toLowerCase();
  if (!type.startsWith('image/')) return fail('image', type || 'unset');
  return pass('image', 'image/*');
}

const SECURITY = [
  ['strict-transport-security', 'max-age='],
  ['x-content-type-options', 'nosniff'],
  ['referrer-policy', 'strict-origin-when-cross-origin'],
  ['x-frame-options', 'SAMEORIGIN'],
  ['content-security-policy-report-only', "default-src 'self'"],
  ['content-security-policy', "frame-ancestors 'self'"],
  ['content-security-policy', "base-uri 'self'"],
  ['content-security-policy', "object-src 'none'"],
  ['content-security-policy', "form-action 'self'"],
];

const cacheCheck = (sample, name, needle) => {
  if (!sample) return fail(name, 'missing sample');
  const cache = clampRemoteText(header(sample.headers, 'cache-control'));
  return cache.includes(needle)
    ? pass(name, needle)
    : fail(name, cache || 'unset');
};

export function evaluateNoindexGate(sample) {
  const robots = clampRemoteText(header(sample.headers, 'x-robots-tag'));
  if (robots.toLowerCase().includes('noindex')) {
    return pass('noindex-gate', 'noindex');
  }
  return fail('noindex-gate', robots ? 'indexable' : 'unset');
}

export function evaluateHeaders(samples) {
  const home = samples['/'];
  if (!home) {
    return [
      fail('security-headers', 'missing sample'),
      fail('noindex', 'missing sample'),
      cacheCheck(samples['/healthz'], 'healthz-cache', 'no-store'),
      cacheCheck(
        samples['/assets/banner/banner.avif'],
        'static-cache',
        'immutable',
      ),
    ];
  }
  const missing = [
    ...new Set(
      SECURITY.filter(
        ([name, needle]) => !header(home.headers, name).includes(needle),
      ).map(([name]) => name),
    ),
  ];
  const robots = clampRemoteText(header(home.headers, 'x-robots-tag'));
  return [
    missing.length
      ? fail('security-headers', `missing ${missing.join(' ')}`)
      : pass('security-headers', 'present'),
    robots.toLowerCase().includes('noindex')
      ? pass('noindex', 'noindex')
      : fail('noindex', robots ? 'indexable' : 'unset'),
    cacheCheck(samples['/healthz'], 'healthz-cache', 'no-store'),
    cacheCheck(
      samples['/assets/banner/banner.avif'],
      'static-cache',
      'immutable',
    ),
  ];
}

export function evaluateBurst(statuses, expected = BURST_COUNT) {
  if (statuses.length !== expected) {
    return fail('rate-limit', `count ${statuses.length}`);
  }
  const limited = statuses.filter((status) => status === 429).length;
  const serverError = statuses.filter((status) => status >= 500).length;
  if (serverError) return fail('rate-limit', `server-error ${serverError}`);
  if (!limited) return fail('rate-limit', 'no-429');
  return pass('rate-limit', `429:${limited}`);
}

export function evaluateForgedBurst(statuses, expected = BURST_COUNT) {
  if (statuses.length !== expected) {
    return fail('rate-limit-forged', `count ${statuses.length}`);
  }
  const limited = statuses.filter((status) => status === 429).length;
  const allowed = statuses.filter(
    (status) => status !== 429 && status < 500,
  ).length;
  const serverError = statuses.filter((status) => status >= 500).length;
  if (serverError) {
    return fail('rate-limit-forged', `server-error ${serverError}`);
  }
  if (!limited) return fail('rate-limit-forged', 'no-429');
  if (allowed >= expected - 1) {
    return fail('rate-limit-forged', 'fresh-bucket');
  }
  return pass('rate-limit-forged', `429:${limited}`);
}

const LONG_LIVED_SECONDS = 86_400;
const CACHE_PERSONAL_PATH = '/api/user';
const CACHE_HEAD = {
  method: 'HEAD',
  headers: { 'accept-encoding': 'br, gzip' },
};

export function vercelCacheControl(vercelJson, source) {
  const rules = Array.isArray(vercelJson?.headers) ? vercelJson.headers : [];
  let value = '';
  for (const rule of rules) {
    if (rule?.source !== source) continue;
    const headers = Array.isArray(rule.headers) ? rule.headers : [];
    const found = headers.find(
      (item) =>
        typeof item?.key === 'string' &&
        item.key.toLowerCase() === 'cache-control',
    );
    if (typeof found?.value === 'string') value = found.value;
  }
  return value;
}

export function cacheControlTokens(value) {
  return value
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

export function extractNextStaticPath(html) {
  const match = /\/_next\/static\/[A-Za-z0-9._/@-]+/.exec(html);
  return match ? match[0] : undefined;
}

export function extractOgImageHref(html) {
  const match =
    /property=["']og:image["'][^>]*content=["']([^"']+)["']|content=["']([^"']+)["'][^>]*property=["']og:image["']/.exec(
      html,
    );
  return match?.[1] || match?.[2] || undefined;
}

export function evaluateCacheSample(name, sample, spec) {
  if (!sample) return fail(name, 'missing sample');
  const cache = clampRemoteText(header(sample.headers, 'cache-control'));
  const encoding = clampRemoteText(header(sample.headers, 'content-encoding'))
    .split(',')[0]
    .trim()
    .toLowerCase();
  const missing = spec.tokens.filter((token) => !cache.includes(token));
  if (missing.length) return fail(name, cache || 'unset');
  if (spec.longLived) {
    const ages = [...cache.matchAll(/(?:s-)?max-age=(\d+)/gi)].map((row) =>
      Number(row[1]),
    );
    const age = ages.length ? Math.max(...ages) : 0;
    if (!/\bimmutable\b/i.test(cache) && age < LONG_LIVED_SECONDS) {
      return fail(name, cache || 'unset');
    }
  }
  if (spec.encoding && encoding !== 'br' && encoding !== 'gzip') {
    return fail(name, `encoding ${encoding || 'unset'}`);
  }
  return pass(name, spec.ok);
}

const countSql = (table, where) =>
  `SELECT COUNT(*)::text AS count FROM "public"."${table}" WHERE ${where}`;
const notLikeAll = (expr, patterns) =>
  patterns.map((pattern) => `${expr} NOT LIKE '${pattern}'`).join(' AND ');
const emailWhere = (column) =>
  `${column} IS NOT NULL AND ${notLikeAll(`lower(${column})`, SYNTHETIC_EMAILS)}`;
const slugTables = ['sponsors', 'bounties_templates'];
const emailColumns = [
  ['user_invites', 'email'],
  ['email_logs', 'email'],
  ['resend_logs', 'email'],
  ['unsubscribed_email', 'email'],
  ['blocked_email', 'email'],
  ['report', 'reporter_email'],
];
const BOUNTY_VIOLATION_SQL =
  'SELECT COUNT(*)::text AS count FROM "public"."bounties" ' +
  'LEFT JOIN "public"."sponsors" ON "sponsors".id = "bounties".sponsor_id ' +
  `WHERE NOT ("bounties".slug LIKE '${QA_PREFIX}' OR (` +
  `"bounties".slug LIKE '${UNTITLED_PREFIX}' AND ` +
  `"sponsors".slug LIKE '${QA_PREFIX}'))`;

/**
 * SQL LIKE with `%` and `_` wildcards. Used by the G4 allowlist helpers.
 */
export function matchesSqlLike(value, pattern) {
  if (typeof value !== 'string' || typeof pattern !== 'string') return false;
  let regex = '^';
  for (const char of pattern) {
    if (char === '%') regex += '.*';
    else if (char === '_') regex += '.';
    else regex += char.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  regex += '$';
  return new RegExp(regex, 's').test(value);
}

/**
 * True when an email matches `@example.com`, `test-%@privy.io`, or
 * `agent+%@agents.christex.foundation`.
 */
export function isAllowedSyntheticEmail(email) {
  if (typeof email !== 'string') return false;
  const lower = email.toLowerCase();
  return SYNTHETIC_EMAILS.some((pattern) => matchesSqlLike(lower, pattern));
}

/**
 * True when a user is a `qa-%` `@example.com` seed row, a Privy test login,
 * or an agent mailbox.
 */
export function isAllowedSyntheticUser(row) {
  if (!isAllowedSyntheticEmail(row?.email)) return false;
  const lower = row.email.toLowerCase();
  if (LOGIN_FIXTURE_EMAILS.some((pattern) => matchesSqlLike(lower, pattern))) {
    return true;
  }
  return (
    typeof row.username === 'string' && matchesSqlLike(row.username, QA_PREFIX)
  );
}

/**
 * True when a bounty slug is `qa-%`, or `untitled-%` owned by a `qa-%` sponsor.
 */
export function isAllowedSyntheticBounty(row) {
  if (typeof row?.slug !== 'string') return false;
  if (matchesSqlLike(row.slug, QA_PREFIX)) return true;
  return (
    matchesSqlLike(row.slug, UNTITLED_PREFIX) &&
    typeof row.sponsorSlug === 'string' &&
    matchesSqlLike(row.sponsorSlug, QA_PREFIX)
  );
}

export const SCAN_RULES = [
  ['user', 'present', countSql('user', `username LIKE '${QA_PREFIX}'`)],
  [
    'user',
    'violation',
    countSql(
      'user',
      `email IS NULL OR (${notLikeAll('lower(email)', SYNTHETIC_EMAILS)})`,
    ),
  ],
  [
    'user',
    'violation',
    countSql(
      'user',
      `(username IS NULL OR username NOT LIKE '${QA_PREFIX}') AND ` +
        `(email IS NULL OR (${notLikeAll('lower(email)', LOGIN_FIXTURE_EMAILS)}))`,
    ),
  ],
  ...slugTables.map((table) => [
    table,
    'violation',
    countSql(table, `slug NOT LIKE '${QA_PREFIX}'`),
  ]),
  ['bounties', 'violation', BOUNTY_VIOLATION_SQL],
  ...emailColumns.map(([table, column]) => [
    table,
    'violation',
    countSql(table, emailWhere(column)),
  ]),
];

export async function countScanViolations(client) {
  const rows = [];
  for (const [table, kind, sql] of SCAN_RULES) {
    const result = await client.query(sql);
    const raw = result.rows[0]?.count;
    if (typeof raw !== 'string' || !/^\d+$/.test(raw)) {
      throw new Error('unexpected count');
    }
    rows.push({ table, kind, count: Number(raw) });
  }
  return rows;
}

export function evaluateScan(rows) {
  const unseeded = rows.filter(
    (row) => row.kind === 'present' && row.count === 0,
  );
  if (unseeded.length) {
    return fail(
      'synthetic-scan',
      `unseeded ${unseeded.map((row) => row.table).join(' ')}`,
    );
  }
  const hits = rows.filter((row) => row.kind === 'violation' && row.count > 0);
  if (hits.length) {
    return fail(
      'synthetic-scan',
      hits.map((row) => `${row.table}:${row.count}`).join(' '),
    );
  }
  return pass('synthetic-scan', 'synthetic-only');
}

export function formatCheckReport(results) {
  return `${results
    .map(
      (result) =>
        `${result.status} ${result.name} ${clampRemoteText(redactText(result.detail))}`,
    )
    .join('\n')}\n`;
}

export function exitCodeFor(results) {
  return results.some((result) => result.status === 'fail') ? 1 : 0;
}

const arg = (flag) => {
  const index = process.argv.indexOf(flag);
  const value = index > 0 ? process.argv[index + 1] : undefined;
  return value !== undefined && !value.startsWith('--') ? value : undefined;
};

const httpUrl = (origin, target) => {
  try {
    const url = target.startsWith('/')
      ? new URL(joinOriginPath(origin, target))
      : new URL(target);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
      return undefined;
    }
    return url;
  } catch {
    return undefined;
  }
};

const makeGet = (origin) => async (requestPath, init) => {
  const headers = new Headers(init?.headers);
  const url = httpUrl(origin, requestPath);
  if (!url) throw new Error('invalid-target');
  const secret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
  const originHost = new URL(origin).hostname;
  if (
    url.hostname === originHost &&
    typeof secret === 'string' &&
    secret.length > 0 &&
    mayAttachProtectionBypass(originHost)
  ) {
    headers.set('x-vercel-protection-bypass', secret);
  }
  const response = await fetch(url.href, {
    ...init,
    headers,
    redirect: 'manual',
    signal: AbortSignal.timeout(FETCH_MS),
  });
  return {
    status: response.status,
    headers: response.headers,
    text: await response.text(),
  };
};

const FETCH_STEPS = {
  '/healthz': 'healthz',
  '/': 'home',
  '/robots.txt': 'robots',
  '/assets/banner/banner.avif': 'static-cache',
  [LISTING_PATH]: 'listing',
};

const stepForPath = (requestPath) => FETCH_STEPS[requestPath] ?? 'fetch';

const collect = async (paths, get) => {
  const samples = {};
  for (const requestPath of paths) {
    try {
      samples[requestPath] = await get(requestPath);
    } catch {
      return fail(stepForPath(requestPath), 'fetch-failed');
    }
  }
  return samples;
};

const runEnvMatrix = async () => {
  const slotArg = arg('--slot') ?? 'staging';
  if (!SLOTS.includes(slotArg)) return [fail('env-matrix', 'unknown slot')];
  const source = arg('--source') === 'github' ? 'github' : 'vercel';
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  if (process.argv.includes('--check-example')) {
    return [
      evaluateEnvExample(
        fs.readFileSync(path.join(root, '.env.example'), 'utf8'),
      ),
    ];
  }
  const namesFile = arg('--names-file');
  let present;
  if (namesFile !== undefined) {
    try {
      const parsed = parseNameList(fs.readFileSync(namesFile, 'utf8'));
      if (!parsed.ok) return [fail('env-matrix', parsed.reason)];
      present = parsed.names;
    } catch {
      return [fail('env-matrix', 'names-file unreadable')];
    }
  }
  process.stdout.write(formatEnvMatrix(slotArg, source, present));
  if (!present) return [pass('env-matrix', 'expected-names')];
  if (source === 'github') {
    const missing = GITHUB_STAGING_NAMES.filter((n) => !present.includes(n));
    return [
      missing.length
        ? fail('env-matrix', `missing ${missing.join(' ')}`)
        : pass('env-matrix', 'github-names'),
    ];
  }
  const diff = diffEnvMatrix(envRowsForSlot(slotArg), present);
  if (diff.missing.length || diff.forbidden.length) {
    return [
      fail(
        'env-matrix',
        `missing ${diff.missing.join(' ') || 'none'} forbidden-present ${diff.forbidden.join(' ') || 'none'}`,
      ),
    ];
  }
  return [pass('env-matrix', 'names-match')];
};

const stagingGet = () => {
  const parsed = parseStagingOrigin(process.env.STAGING_BASE_URL);
  if (!parsed.ok) return skip('staging', parsed.reason);
  const secret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
  if (typeof secret === 'string' && secret.length > 0) {
    const hostname = new URL(parsed.origin).hostname;
    if (!mayAttachProtectionBypass(hostname)) {
      return fail('staging', 'STAGING_BASE_URL host is not allowed');
    }
  }
  return makeGet(parsed.origin);
};

const readHome = async (get) => {
  try {
    const home = await get('/');
    const gate = evaluateNoindexGate(home);
    return gate.status === 'pass' ? { home } : { result: gate };
  } catch {
    return { result: fail('home', 'fetch-failed') };
  }
};

const runHttp = (paths, evaluate) => async () => {
  const get = stagingGet();
  if (typeof get !== 'function') return [get];
  const gated = await readHome(get);
  if (!gated.home) return [gated.result];
  const samples = await collect(
    paths.filter((pathName) => pathName !== '/'),
    get,
  );
  return 'status' in samples
    ? [samples]
    : [...evaluate({ ...samples, '/': gated.home })];
};

const probeImage = async (get, html) => {
  const href = extractHomeImageHref(html);
  if (!href) return fail('image', 'missing image');
  try {
    return evaluateImage(await get(href));
  } catch {
    return fail('image', 'fetch-failed');
  }
};

const runSmoke = async () => {
  const get = stagingGet();
  if (typeof get !== 'function') return [get];
  const gated = await readHome(get);
  if (!gated.home) return [gated.result];
  const samples = await collect(['/healthz', '/robots.txt', LISTING_PATH], get);
  if ('status' in samples) return [samples];
  const merged = { ...samples, '/': gated.home };
  return [
    ...evaluateSmoke(merged),
    evaluateListing(merged[LISTING_PATH]),
    await probeImage(get, gated.home.text),
  ];
};

const forgedClientHeaders = (index) => ({
  'x-forwarded-for': `203.0.113.${(index % 250) + 1}`,
  'x-real-ip': `198.51.100.${(index % 250) + 1}`,
});

const collectBurst = async (get, headersForIndex) => {
  const statuses = [];
  for (let i = 0; i < BURST_COUNT; i += 1) {
    try {
      const sample = await get(
        BURST_PATH,
        headersForIndex ? { headers: headersForIndex(i) } : undefined,
      );
      statuses.push(sample.status);
    } catch {
      return { ok: false };
    }
  }
  return { ok: true, statuses };
};

const runRateLimit = async () => {
  const get = stagingGet();
  if (typeof get !== 'function') return [get];
  const gated = await readHome(get);
  if (!gated.home) return [gated.result];
  const first = await collectBurst(get);
  if (!first.ok) return [fail('rate-limit', 'fetch-failed')];
  const forged = await collectBurst(get, forgedClientHeaders);
  if (!forged.ok) return [fail('rate-limit-forged', 'fetch-failed')];
  return [evaluateBurst(first.statuses), evaluateForgedBurst(forged.statuses)];
};

const cacheProbe = async (get, target) => {
  const head = await get(target, CACHE_HEAD);
  return head.status === 405
    ? get(target, { headers: CACHE_HEAD.headers })
    : head;
};

const probeCache = async (get, name, target, spec) => {
  try {
    return evaluateCacheSample(name, await cacheProbe(get, target), spec);
  } catch {
    return fail(name, 'fetch-failed');
  }
};

const runCache = async () => {
  const get = stagingGet();
  if (typeof get !== 'function') return [get];
  const gated = await readHome(get);
  if (!gated.home) return [gated.result];
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  let vercel;
  try {
    vercel = JSON.parse(
      fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'),
    );
  } catch {
    return [fail('cache', 'vercel.json')];
  }
  const tokensFor = (source) =>
    cacheControlTokens(vercelCacheControl(vercel, source));
  const htmlTokens = tokensFor('/');
  const staticTokens = tokensFor('/_next/static/:path*');
  const apiTokens = tokensFor('/api/:path*');
  const healthzTokens = tokensFor('/healthz');
  if (
    !htmlTokens.length ||
    !staticTokens.length ||
    !apiTokens.length ||
    !healthzTokens.length
  ) {
    return [fail('cache', 'vercel.json')];
  }
  const spec = (tokens, ok, encoding = true) => ({
    tokens,
    longLived: false,
    encoding,
    ok,
  });
  const staticPath = extractNextStaticPath(gated.home.text);
  const ogHref = extractOgImageHref(gated.home.text);
  return [
    staticPath
      ? await probeCache(
          get,
          'cache-static',
          staticPath,
          spec(staticTokens, 'immutable'),
        )
      : fail('cache-static', 'missing asset'),
    await probeCache(get, 'cache-html', '/', spec(htmlTokens, 's-maxage')),
    await probeCache(
      get,
      'cache-personal',
      CACHE_PERSONAL_PATH,
      spec(apiTokens, 'private no-store'),
    ),
    await probeCache(
      get,
      'cache-healthz',
      '/healthz',
      spec(healthzTokens, 'no-store'),
    ),
    ogHref
      ? await probeCache(get, 'cache-image', ogHref, {
          tokens: [],
          longLived: true,
          encoding: false,
          ok: 'long-lived',
        })
      : fail('cache-image', 'missing image'),
  ];
};

const runScan = async () => {
  const url = process.env.DATABASE_URL;
  if (typeof url !== 'string' || url.trim().length === 0) {
    return [skip('synthetic-scan', 'DATABASE_URL unset')];
  }
  const guard = assertScanDatabaseUrl(url, process.env.STAGING_NEON_ENDPOINT);
  if (!guard.ok) return [fail('synthetic-scan', guard.reason)];
  const ignorePgError = () => {};
  let client;
  try {
    client = new Client(pgAdapterConfig(url));
    client.on('error', ignorePgError);
    await client.connect();
    return [evaluateScan(await countScanViolations(client))];
  } catch {
    return [fail('synthetic-scan', 'database-error')];
  } finally {
    if (client !== undefined) {
      try {
        await client.end();
      } catch {
        ignorePgError();
      }
    }
  }
};

const COMMANDS = {
  'env-matrix': runEnvMatrix,
  smoke: runSmoke,
  headers: runHttp(HEADER_PATHS, evaluateHeaders),
  'rate-limit': runRateLimit,
  cache: runCache,
  scan: runScan,
};

const run = async () => {
  const command = process.argv[2];
  if (!command || command.startsWith('--')) {
    process.stderr.write(
      'usage: node scripts/staging-checks.mjs <env-matrix|smoke|headers|rate-limit|cache|scan|all>\n',
    );
    return 2;
  }
  const names =
    command === 'all'
      ? Object.keys(COMMANDS)
      : Object.hasOwn(COMMANDS, command)
        ? [command]
        : [];
  if (!names.length) {
    process.stderr.write('unknown command\n');
    return 2;
  }
  const results = [];
  for (const name of names) results.push(...(await COMMANDS[name]()));
  process.stdout.write(formatCheckReport(results));
  return exitCodeFor(results);
};

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  run()
    .then((code) => process.exit(code))
    .catch((error) => {
      const message = error instanceof Error ? error.message : 'error';
      process.stderr.write(`${redactText(message)}\n`);
      process.exit(1);
    });
}
