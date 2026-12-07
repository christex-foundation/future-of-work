#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// SPDX headers on files added after R0 on develop (Exit Bar H13).
// Base is #62 on develop, 56c9f08a1. Files in that tree stay as they were.
// node scripts/ci/check-spdx.mjs [--root .] [--base <sha>] [--name-only path]
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const SPDX = 'SPDX-License-Identifier: AGPL-3.0-only';
const DEFAULT_BASE = '56c9f08a168800bb0f3e0c5f11652ad8782dee50';
const SCAN_LINES = 8;

const COMMENT = {
  '.cjs': { open: '// ' },
  '.cts': { open: '// ' },
  '.css': { open: '/* ', close: ' */' },
  '.js': { open: '// ' },
  '.jsx': { open: '// ' },
  '.md': { open: '<!-- ', close: ' -->' },
  '.mdx': { open: '<!-- ', close: ' -->' },
  '.mjs': { open: '// ' },
  '.mts': { open: '// ' },
  '.py': { open: '# ' },
  '.scss': { open: '// ' },
  '.sh': { open: '# ' },
  '.sql': { open: '-- ' },
  '.ts': { open: '// ' },
  '.tsx': { open: '// ' },
  '.yaml': { open: '# ' },
  '.yml': { open: '# ' },
};

const arg = (flag, fallback) => {
  const i = process.argv.indexOf(flag);
  const value = i > 0 ? process.argv[i + 1] : undefined;
  return value && !value.startsWith('--') ? value : fallback;
};

const root = path.resolve(arg('--root', '.'));
const base = arg('--base', DEFAULT_BASE);
const nameOnly = arg('--name-only', '');

const problems = [];

const extOf = (file) => {
  const baseName = path.basename(file);
  const dot = baseName.indexOf('.');
  if (dot < 0) return '';
  return baseName.slice(dot).toLowerCase();
};

const commentFor = (file) => {
  const full = extOf(file);
  if (COMMENT[full]) return COMMENT[full];
  return COMMENT[path.extname(file).toLowerCase()];
};

const listedFiles = () => {
  if (nameOnly) {
    return fs
      .readFileSync(path.resolve(nameOnly), 'utf8')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  }
  const result = spawnSync(
    'git',
    ['diff', '--diff-filter=A', '--name-only', '--no-renames', base, 'HEAD'],
    { cwd: root, encoding: 'utf8' },
  );
  if (result.status !== 0) {
    problems.push(
      `git-diff ${result.stderr?.trim() || result.stdout?.trim() || 'failed'}`,
    );
    return [];
  }
  return result.stdout.split(/\r?\n/).filter(Boolean);
};

const hasSpdx = (abs) => {
  const text = fs.readFileSync(abs, 'utf8');
  const head = text.split(/\r?\n/).slice(0, SCAN_LINES).join('\n');
  return head.includes(SPDX);
};

for (const rel of listedFiles()) {
  const style = commentFor(rel);
  if (!style) continue;
  const abs = path.join(root, rel);
  if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
    problems.push(`missing ${rel}`);
    continue;
  }
  if (!hasSpdx(abs)) {
    problems.push(`missing-spdx ${rel}`);
  }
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
