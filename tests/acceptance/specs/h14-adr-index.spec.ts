// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// H14: every file in docs/adr is in the index with a valid status.
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '../support/fixtures';
import { ac } from '../support/ac';

const VALID = new Set(['Proposed', 'Accepted', 'Superseded', 'Rejected']);
const REPO = process.cwd();
const ADR_DIR = path.join(REPO, 'docs/adr');
const INDEX = path.join(REPO, 'docs/README.md');

function statusKind(raw: string): string | undefined {
  const text = raw.replace(/\*\*/g, '').trim();
  const lower = text.toLowerCase();
  if (/\bsuperseded\b/.test(lower)) {
    return 'Superseded';
  }
  if (/^accepted\b/.test(lower)) {
    return 'Accepted';
  }
  if (/^proposed\b/.test(lower)) {
    return 'Proposed';
  }
  if (/^rejected\b/.test(lower)) {
    return 'Rejected';
  }
  return undefined;
}

test(`${ac('H14')} every ADR file is in the docs index with a valid status`, {
  tag: ['@public'],
}, () => {
  const files = fs
    .readdirSync(ADR_DIR)
    .filter((name) => /^\d{4}-.+\.md$/.test(name))
    .sort();
  expect(files.length, 'docs/adr has numbered records').toBeGreaterThan(0);

  const fileByNum = new Map<string, string>();
  for (const name of files) {
    const num = name.slice(0, 4);
    expect(fileByNum.has(num), `duplicate ADR file ${num}`).toBe(false);
    fileByNum.set(num, name);
    const text = fs.readFileSync(path.join(ADR_DIR, name), 'utf8');
    const match = text.match(/^- Status:\s*(.+)$/m);
    expect(match, `status line in ${name}`).toBeTruthy();
    const kind = statusKind(match?.[1] ?? '');
    expect(kind, `valid status in ${name}`).toBeDefined();
    expect(VALID.has(kind ?? ''), `${name} status ${match?.[1]}`).toBe(true);
  }

  const indexedFiles = new Set<string>();
  const skipped = new Map<string, string>();
  const indexedNums = new Set<string>();
  const lines = fs.readFileSync(INDEX, 'utf8').split(/\r?\n/);
  let inTable = false;
  for (const line of lines) {
    if (!line.startsWith('|')) {
      if (inTable) {
        break;
      }
      continue;
    }
    const cols = line
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((cell) => cell.trim());
    if (cols[0] === 'ADR') {
      inTable = true;
      continue;
    }
    if (!inTable || /^-{3,}$/.test((cols[0] ?? '').replaceAll(' ', ''))) {
      continue;
    }
    const numMatch = (cols[0] ?? '').match(/(\d{4})/);
    if (numMatch === null) {
      continue;
    }
    const num = numMatch[1] ?? '';
    indexedNums.add(num);
    const statusCol = cols[2] ?? '';
    const linkMatch = (cols[0] ?? '').match(/\]\(([^)]+)\)/);
    if (/^skipped\b/i.test(statusCol.replace(/\*\*/g, '').trim())) {
      skipped.set(num, statusCol);
      continue;
    }
    expect(linkMatch, `index link for ${num}`).toBeTruthy();
    const expected = fileByNum.get(num);
    expect(expected, `ADR file for indexed ${num}`).toBeDefined();
    const href = linkMatch?.[1] ?? '';
    expect(
      href.endsWith(expected ?? '') || href.includes(`/${expected}`),
      `index link for ${num} points at ${expected}`,
    ).toBe(true);
    if (expected !== undefined) {
      indexedFiles.add(expected);
    }
  }

  for (const [num, name] of fileByNum) {
    expect(indexedFiles.has(name), `${name} is in the index`).toBe(true);
    expect(skipped.has(num), `${num} is skipped but has a file`).toBe(false);
  }

  const maxNum = Math.max(
    0,
    ...[...fileByNum.keys(), ...indexedNums].map((n) => Number(n)),
  );
  for (let n = 1; n <= maxNum; n += 1) {
    const num = String(n).padStart(4, '0');
    expect(
      fileByNum.has(num) || skipped.has(num),
      `ADR ${num} is a file or a skipped index row`,
    ).toBe(true);
  }
});
