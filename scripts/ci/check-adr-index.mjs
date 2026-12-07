#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// ADR index completeness and status set (Exit Bar H14, ADR-0001).
// node scripts/ci/check-adr-index.mjs [--root .] [--index docs/README.md] [--adr docs/adr]
import fs from 'node:fs';
import path from 'node:path';

const VALID = new Set(['Proposed', 'Accepted', 'Superseded', 'Rejected']);

const arg = (flag, fallback) => {
  const i = process.argv.indexOf(flag);
  const value = i > 0 ? process.argv[i + 1] : undefined;
  return value && !value.startsWith('--') ? value : fallback;
};

const root = path.resolve(arg('--root', '.'));
const indexRel = arg('--index', 'docs/README.md');
const adrRel = arg('--adr', 'docs/adr');
const indexPath = path.resolve(root, indexRel);
const adrDir = path.resolve(root, adrRel);

const problems = [];

const statusKind = (raw) => {
  const text = raw.replace(/\*\*/g, '').trim();
  const lower = text.toLowerCase();
  if (/\bsuperseded\b/.test(lower)) return 'Superseded';
  if (/^accepted\b/.test(lower)) return 'Accepted';
  if (/^proposed\b/.test(lower)) return 'Proposed';
  if (/^rejected\b/.test(lower)) return 'Rejected';
  return null;
};

const pad = (n) => String(n).padStart(4, '0');

const cells = (line) =>
  line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());

if (!fs.existsSync(indexPath)) {
  problems.push(`index-missing ${path.relative(root, indexPath)}`);
}
if (!fs.existsSync(adrDir)) {
  problems.push(`adr-dir-missing ${path.relative(root, adrDir)}`);
}

const files = fs.existsSync(adrDir)
  ? fs
      .readdirSync(adrDir)
      .filter((name) => /^\d{4}-.+\.md$/.test(name))
      .sort()
  : [];

const fileByNum = new Map();
for (const name of files) {
  const num = name.slice(0, 4);
  if (fileByNum.has(num)) {
    problems.push(`duplicate-file ${num}`);
  }
  fileByNum.set(num, name);
  const abs = path.join(adrDir, name);
  const text = fs.readFileSync(abs, 'utf8');
  const match = text.match(/^- Status:\s*(.+)$/m);
  if (!match) {
    problems.push(`status-missing ${name}`);
    continue;
  }
  const kind = statusKind(match[1]);
  if (!kind || !VALID.has(kind)) {
    problems.push(`status-invalid ${name} ${match[1].trim()}`);
  }
}

const indexedFiles = new Set();
const skipped = new Map();
const indexedNums = new Set();

if (fs.existsSync(indexPath)) {
  const lines = fs.readFileSync(indexPath, 'utf8').split(/\r?\n/);
  let inTable = false;
  for (const line of lines) {
    if (!line.startsWith('|')) {
      if (inTable) break;
      continue;
    }
    const cols = cells(line);
    if (cols.length < 3) continue;
    if (cols[0] === 'ADR') {
      inTable = true;
      continue;
    }
    if (!inTable) continue;
    if (/^-{3,}$/.test(cols[0].replaceAll(' ', ''))) continue;
    const numMatch = cols[0].match(/(\d{4})/);
    if (!numMatch) continue;
    const num = numMatch[1];
    indexedNums.add(num);
    const statusCol = cols[2] ?? '';
    const linkMatch = cols[0].match(/\]\(([^)]+)\)/);
    if (/^skipped\b/i.test(statusCol.replace(/\*\*/g, '').trim())) {
      const reason = statusCol.replace(/^skipped\.?\s*/i, '').trim();
      if (!reason) {
        problems.push(`skipped-no-reason ${num}`);
      }
      skipped.set(num, reason);
      continue;
    }
    if (!linkMatch) {
      problems.push(`index-unlinked ${num}`);
      continue;
    }
    const href = linkMatch[1];
    const expected = fileByNum.get(num);
    if (!expected) {
      problems.push(`index-missing-file ${num}`);
      continue;
    }
    if (!href.endsWith(expected) && !href.includes(`/${expected}`)) {
      problems.push(`index-wrong-link ${num} ${href}`);
    }
    indexedFiles.add(expected);
  }
}

for (const [num, name] of fileByNum) {
  if (!indexedFiles.has(name)) {
    problems.push(`not-in-index ${name}`);
  }
  if (skipped.has(num)) {
    problems.push(`skipped-has-file ${num}`);
  }
}

const maxNum = Math.max(
  0,
  ...[...fileByNum.keys(), ...indexedNums].map((n) => Number(n)),
);
for (let n = 1; n <= maxNum; n += 1) {
  const num = pad(n);
  if (fileByNum.has(num) || skipped.has(num)) continue;
  problems.push(`unaccounted ${num}`);
}

const unique = [...new Set(problems)].sort();
for (const line of unique) {
  console.log(line);
}
if (unique.length) {
  process.exitCode = 1;
} else {
  console.log('OK');
}
