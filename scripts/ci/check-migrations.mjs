#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Expand-then-contract guard (Exit Bar H12, ADR-0032).
// After 0000_baseline, DROP, RENAME, and ALTER COLUMN TYPE fail
// unless the SQL file has a `-- contract:` line comment.
// node scripts/ci/check-migrations.mjs [--root .]
import fs from 'node:fs';
import path from 'node:path';

const BASELINE_FOLDER = '0000_baseline';
const MIGRATIONS_REL = 'prisma/migrations';
const KINDS = /** @type {const} */ ([
  ['drop', /\bDROP\b/i],
  ['rename', /\bRENAME\b/i],
  [
    'type-change',
    /\bALTER\s+COLUMN\b(?:(?!;)[\s\S])*?\b(?:SET\s+DATA\s+)?TYPE\b/i,
  ],
]);

const arg = (flag, fallback) => {
  const i = process.argv.indexOf(flag);
  const value = i > 0 ? process.argv[i + 1] : undefined;
  return value && !value.startsWith('--') ? value : fallback;
};

const root = path.resolve(arg('--root', '.'));
const migrationsDir = path.join(root, MIGRATIONS_REL);

/**
 * @param {string} sql
 * @returns {string}
 */
const stripStrings = (sql) =>
  sql.replace(/'(?:''|[^'])*'/g, "''").replace(/"(?:""|[^"])*"/g, '""');

/**
 * @param {string} sql
 * @returns {string}
 */
const stripIgnored = (sql) =>
  stripStrings(sql)
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--[^\n]*/g, ' ');

/**
 * @param {string} sql
 * @returns {boolean}
 */
const hasContractMarker = (sql) =>
  /^\s*--\s*contract:/im.test(stripStrings(sql));

/**
 * @param {string} sql
 * @returns {readonly string[]}
 */
const forbiddenKinds = (sql) => {
  const body = stripIgnored(sql);
  return KINDS.filter(([, re]) => re.test(body)).map(([kind]) => kind);
};

/**
 * @returns {readonly string[]}
 */
const problemsOf = () => {
  if (
    !fs.existsSync(migrationsDir) ||
    !fs.statSync(migrationsDir).isDirectory()
  ) {
    return [`migrations missing: ${MIGRATIONS_REL}`];
  }

  const folders = fs
    .readdirSync(migrationsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  const problems = [];
  for (const folder of folders) {
    const rel = `${MIGRATIONS_REL}/${folder}/migration.sql`;
    const sqlPath = path.join(migrationsDir, folder, 'migration.sql');
    if (!fs.existsSync(sqlPath)) continue;
    if (folder === BASELINE_FOLDER) continue;
    const sql = fs.readFileSync(sqlPath, 'utf8');
    if (hasContractMarker(sql)) continue;
    for (const kind of forbiddenKinds(sql)) {
      problems.push(`unmarked ${kind}: ${rel}`);
    }
  }
  return problems;
};

const problems = problemsOf();
for (const line of problems) console.log(line);
if (problems.length) process.exitCode = 1;
else console.log('OK');
