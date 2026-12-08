#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Exit Bar H15 (dead integrations) and H5 (`db push` in .github, scripts, package.json).
// node scripts/ci/check-forbidden-patterns.mjs [--root .]
import fs from 'node:fs';
import path from 'node:path';

const arg = (flag, fallback) => {
  const i = process.argv.indexOf(flag);
  const value = i > 0 ? process.argv[i + 1] : undefined;
  return value && !value.startsWith('--') ? value : fallback;
};

const root = path.resolve(arg('--root', '.'));

const DEAD = [
  'sumsub',
  'earncognito',
  'airtable',
  'zerobounce',
  'next-auth',
  'next-axiom',
  'third-parties',
  'mysql',
  'mariadb',
  'planetscale',
  'googleapis',
];

const DEAD_RE = new RegExp(DEAD.join('|'), 'i');
const DB_PUSH_RE = /db push/;

const SKIP_DIR = new Set([
  '.git',
  '.next',
  'coverage',
  'node_modules',
  'out',
  'src/generated',
  'test-results',
]);

// prefix, pattern (null = every dead-integration needle), reason
const ALLOW = [
  [
    'docs/',
    null,
    'historical ADRs, cleanup notes, and the target March schema',
  ],
  [
    'pnpm-lock.yaml',
    null,
    'optional peers of WalletConnect, not a live PlanetScale or MySQL engine',
  ],
  [
    'scripts/ci/check-forbidden-patterns.mjs',
    null,
    'this checker names the needles',
  ],
  [
    'scripts/ci/check-assets.mjs',
    'googleapis',
    'forbids fonts.googleapis.com in app code',
  ],
  [
    'tests/unit/ci/check-assets.test.ts',
    'googleapis',
    'fixture for the fonts.googleapis.com forbid',
  ],
  [
    'tests/unit/security-headers.test.ts',
    'googleapis',
    'asserts CSP does not include fonts.googleapis.com',
  ],
  [
    'tests/unit/assert-staging-database-url.test.ts',
    'mysql',
    'rejects mysql:// URLs',
  ],
  [
    'tests/db/json-filters.test.ts',
    'mysql',
    'documents JSON_CONTAINS case behaviour',
  ],
  [
    'src/interface/skills.ts',
    'mysql',
    'skill label MySQL, not the database engine',
  ],
];

const rel = (abs) => path.relative(root, abs).split(path.sep).join('/');

const skipRel = (file) => {
  const parts = file.split('/');
  if (parts.includes('node_modules') || parts.includes('.git')) return true;
  if (file === 'src/generated' || file.startsWith('src/generated/'))
    return true;
  return SKIP_DIR.has(parts[0]);
};

const allowed = (file, pattern) => {
  for (const [prefix, only, reason] of ALLOW) {
    if (file !== prefix && !file.startsWith(prefix)) continue;
    if (only !== null && only !== pattern) continue;
    return reason;
  }
  return null;
};

const walk = (dir, out) => {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    const file = rel(abs);
    if (skipRel(file)) continue;
    if (entry.isDirectory()) walk(abs, out);
    else out.push(file);
  }
};

const problems = [];
const files = [];
walk(root, files);

for (const file of files) {
  const abs = path.join(root, file);
  const buf = fs.readFileSync(abs);
  if (buf.includes(0)) continue;
  const text = buf.toString('utf8');
  const lines = text.split(/\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    const dead = line.match(DEAD_RE);
    if (dead) {
      const pattern = dead[0].toLowerCase();
      if (!allowed(file, pattern)) {
        problems.push(`${file}:${i + 1}: ${pattern}`);
      }
    }
    const inDbPushRoot =
      file === 'package.json' ||
      file.startsWith('.github/') ||
      file.startsWith('scripts/');
    if (inDbPushRoot && DB_PUSH_RE.test(line) && !allowed(file, 'db push')) {
      problems.push(`${file}:${i + 1}: db push`);
    }
  }
}

if (problems.length) {
  for (const line of problems) console.log(line);
  process.exitCode = 1;
} else {
  console.log('OK');
}
