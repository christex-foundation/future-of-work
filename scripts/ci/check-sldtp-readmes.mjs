#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Fail if a first-level src/sldtp/* folder lacks README.md.
import fs from 'node:fs';
import path from 'node:path';

const rootFlag = process.argv.indexOf('--root');
const root = path.resolve(
  rootFlag > 0 && process.argv[rootFlag + 1] ? process.argv[rootFlag + 1] : '.',
);
const sldtp = path.join(root, 'src/sldtp');

if (!fs.existsSync(sldtp)) {
  process.stderr.write('missing src/sldtp\n');
  process.exit(1);
}

const missing = [];
for (const entry of fs.readdirSync(sldtp, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const readme = path.join(sldtp, entry.name, 'README.md');
  if (!fs.existsSync(readme)) {
    missing.push(`src/sldtp/${entry.name}/README.md`);
  }
}

if (missing.length > 0) {
  process.stderr.write(`missing sldtp README:\n${missing.join('\n')}\n`);
  process.exit(1);
}
