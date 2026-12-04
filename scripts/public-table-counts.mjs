#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// node scripts/public-table-counts.mjs --heading TEXT [--out FILE] [--compare FILE]
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from 'pg';

import { pgAdapterConfig } from '../src/lib/server/pg-ssl.ts';

/**
 * @typedef {Object} TableCount
 * @property {string} table
 * @property {number} count
 */

/**
 * @typedef {Object} CountMismatch
 * @property {string} table
 * @property {number | undefined} first
 * @property {number | undefined} second
 */

/**
 * @typedef {{ readonly ok: true, readonly counts: TableCount[] } | { readonly ok: false, readonly reason: 'compare-unreadable' | 'compare-invalid' }} CountsFileResult
 */

const LIST_PUBLIC_TABLES = `
SELECT c.relname AS name
FROM pg_catalog.pg_class AS c
INNER JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind = 'r'
ORDER BY c.relname
`;

/**
 * @param {string} name
 * @returns {string}
 */
const quoteIdent = (name) => `"${name.replaceAll('"', '""')}"`;

/**
 * @param {string} flag
 * @returns {string | undefined}
 */
const arg = (flag) => {
  const index = process.argv.indexOf(flag);
  const value = index > 0 ? process.argv[index + 1] : undefined;
  return value !== undefined && !value.startsWith('--') ? value : undefined;
};

/**
 * @param {import('pg').Client} client
 * @returns {Promise<TableCount[]>}
 */
export async function loadCounts(client) {
  const listed = await client.query(LIST_PUBLIC_TABLES);
  /** @type {TableCount[]} */
  const counts = [];
  for (const row of listed.rows) {
    const table = row.name;
    if (typeof table !== 'string') {
      throw new Error('unexpected table name');
    }
    const counted = await client.query(
      `SELECT COUNT(*)::text AS count FROM "public".${quoteIdent(table)}`,
    );
    const firstRow = counted.rows[0];
    const raw = firstRow === undefined ? undefined : firstRow.count;
    if (typeof raw !== 'string' || !/^\d+$/.test(raw)) {
      throw new Error('unexpected count');
    }
    counts.push({ table, count: Number(raw) });
  }
  return counts;
}

/**
 * @param {readonly TableCount[]} first
 * @param {readonly TableCount[]} second
 * @returns {CountMismatch[]}
 */
export function diffCounts(first, second) {
  const firstByTable = new Map(first.map((row) => [row.table, row.count]));
  const secondByTable = new Map(second.map((row) => [row.table, row.count]));
  const tables = [
    ...new Set([...firstByTable.keys(), ...secondByTable.keys()]),
  ].sort();
  /** @type {CountMismatch[]} */
  const mismatches = [];
  for (const table of tables) {
    const left = firstByTable.get(table);
    const right = secondByTable.get(table);
    if (left === right) continue;
    mismatches.push({ table, first: left, second: right });
  }
  return mismatches;
}

/**
 * @param {string} heading
 * @param {readonly TableCount[]} counts
 * @returns {string}
 */
export function formatCountLines(heading, counts) {
  const lines = [
    heading,
    ...counts.map((row) => `${row.table} ${row.count}`),
    '',
  ];
  return lines.join('\n');
}

/**
 * @param {unknown} value
 * @returns {CountsFileResult}
 */
const parseCounts = (value) => {
  if (!Array.isArray(value)) return { ok: false, reason: 'compare-invalid' };
  /** @type {TableCount[]} */
  const counts = [];
  for (const row of value) {
    if (typeof row !== 'object' || row === null || Array.isArray(row)) {
      return { ok: false, reason: 'compare-invalid' };
    }
    const record = /** @type {Record<string, unknown>} */ (row);
    const table = record.table;
    const count = record.count;
    if (
      typeof table !== 'string' ||
      typeof count !== 'number' ||
      !Number.isInteger(count)
    ) {
      return { ok: false, reason: 'compare-invalid' };
    }
    counts.push({ table, count });
  }
  return { ok: true, counts };
};

/**
 * @param {string} file
 * @returns {CountsFileResult}
 */
const readCountsFile = (file) => {
  /** @type {string} */
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    return { ok: false, reason: 'compare-unreadable' };
  }
  /** @type {unknown} */
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'compare-invalid' };
  }
  return parseCounts(parsed);
};

/**
 * @param {number | undefined} count
 * @returns {string}
 */
const countText = (count) => (count === undefined ? 'absent' : String(count));

const ignorePgError = () => {};

/**
 * @returns {Promise<number>}
 */
const run = async () => {
  const url = process.env.DATABASE_URL;
  if (typeof url !== 'string' || url.trim().length === 0) {
    process.stderr.write('missing-database-url\n');
    return 1;
  }
  const heading = arg('--heading');
  if (heading === undefined) {
    process.stderr.write('missing-heading\n');
    return 1;
  }

  const client = new Client(pgAdapterConfig(url));
  client.on('error', ignorePgError);

  /** @type {TableCount[]} */
  let counts;
  try {
    await client.connect();
    counts = await loadCounts(client);
  } catch {
    process.stderr.write('database-error\n');
    return 1;
  } finally {
    try {
      await client.end();
    } catch {
      ignorePgError();
    }
  }

  const text = formatCountLines(heading, counts);
  process.stdout.write(text);
  const summary = process.env.GITHUB_STEP_SUMMARY;
  if (typeof summary === 'string' && summary.length > 0) {
    appendFileSync(summary, text);
  }
  const outPath = arg('--out');
  if (outPath !== undefined) {
    writeFileSync(outPath, `${JSON.stringify(counts)}\n`);
  }

  const comparePath = arg('--compare');
  if (comparePath === undefined) return 0;
  const previous = readCountsFile(comparePath);
  if (!previous.ok) {
    process.stderr.write(`${previous.reason}\n`);
    return 1;
  }
  const mismatches = diffCounts(previous.counts, counts);
  if (mismatches.length === 0) return 0;
  for (const mismatch of mismatches) {
    process.stderr.write(
      `${mismatch.table} ${countText(mismatch.first)} ${countText(mismatch.second)}\n`,
    );
  }
  return 1;
};

const invokedAsCli = () => {
  const entry = process.argv[1];
  if (entry === undefined) return false;
  return path.resolve(entry) === fileURLToPath(import.meta.url);
};

if (invokedAsCli()) {
  run()
    .then((code) => {
      process.exit(code);
    })
    .catch(() => {
      process.stderr.write('database-error\n');
      process.exit(1);
    });
}
