#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Fail if README.md is missing a handbook heading (Exit Bar A10).
// node scripts/ci/check-readme-headings.mjs [--root .] [--readme README.md]
import fs from 'node:fs';
import path from 'node:path';

const HEADINGS = [
  'What the project is',
  'Prerequisites',
  'Setup',
  'Environment variables needed',
  'How to run',
  'How to test',
  'How to deploy',
];

const arg = (flag, fallback) => {
  const i = process.argv.indexOf(flag);
  const value = i > 0 ? process.argv[i + 1] : undefined;
  return value && !value.startsWith('--') ? value : fallback;
};

const root = path.resolve(arg('--root', '.'));
const readmeRel = arg('--readme', 'README.md');
const readmePath = path.resolve(root, readmeRel);

if (!fs.existsSync(readmePath)) {
  process.stderr.write(`missing ${readmeRel}\n`);
  process.exit(1);
}

const text = fs.readFileSync(readmePath, 'utf8');
const found = new Set();
let inFence = false;
for (const line of text.split(/\r?\n/)) {
  if (line.startsWith('```')) {
    inFence = !inFence;
    continue;
  }
  if (inFence) continue;
  const match = line.match(/^#{1,6}\s+(.+?)\s*$/);
  if (match === null || match[1] === undefined) continue;
  found.add(match[1]);
}

const missing = HEADINGS.filter((heading) => !found.has(heading));

if (missing.length > 0) {
  process.stderr.write(
    `missing-heading ${missing.join('\nmissing-heading ')}\n`,
  );
  process.exit(1);
}

process.stdout.write('OK\n');
