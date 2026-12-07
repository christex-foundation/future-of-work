#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Dependency licence allowlist (Exit Bar H13).
// Reads `pnpm licenses list --json` (prod + dev) unless --licenses-json is set.
// node scripts/ci/check-licenses.mjs [--root .] [--licenses-json path] [--exceptions path] [--skip-file] [--skip-tree]
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// GitHub's AGPL-3.0 body (FSF text, https://fsf.org/). Do not edit LICENSE by hand.
const EXPECTED_LICENSE_SHA256 =
  '8486a10c4393cee1c25392769ddd3b2d6c242d6ec7928e1414efff7dfb2f07ef';

const ALLOWED_IDS = new Set([
  'MIT',
  'Apache-2.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'ISC',
  '0BSD',
  'MPL-2.0',
]);

const COPYLEFT_ID =
  /^(LGPL|AGPL|GPL)(-[0-9]+(\.[0-9]+)*)?(\+|-only|-or-later)?$/i;

const DECISION_IDS = new Set([
  'CC0-1.0',
  'Unlicense',
  'BlueOak-1.0.0',
  'CC-BY-4.0',
  'Python-2.0',
  'MIT-0',
]);

const arg = (flag, fallback) => {
  const i = process.argv.indexOf(flag);
  const value = i > 0 ? process.argv[i + 1] : undefined;
  return value && !value.startsWith('--') ? value : fallback;
};

const hasFlag = (flag) => process.argv.includes(flag);

const root = path.resolve(arg('--root', '.'));
const skipFile = hasFlag('--skip-file');
const skipTree = hasFlag('--skip-tree');
const jsonPath = arg('--licenses-json', '');
const exceptionsPath = path.resolve(
  root,
  arg('--exceptions', 'scripts/ci/license-exceptions.txt'),
);

const problems = [];

const stripOuterParens = (value) => {
  let text = value.trim();
  while (text.startsWith('(') && text.endsWith(')')) {
    let depth = 0;
    let wraps = true;
    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i];
      if (ch === '(') depth += 1;
      else if (ch === ')') {
        depth -= 1;
        if (depth === 0 && i !== text.length - 1) {
          wraps = false;
          break;
        }
      }
    }
    if (!wraps) break;
    text = text.slice(1, -1).trim();
  }
  return text;
};

const splitTop = (value, op) => {
  const needle = ` ${op} `;
  const parts = [];
  let depth = 0;
  let start = 0;
  const upper = value.toUpperCase();
  const opUpper = needle.toUpperCase();
  for (let i = 0; i < value.length; i += 1) {
    const ch = value[i];
    if (ch === '(') depth += 1;
    else if (ch === ')') depth -= 1;
    else if (depth === 0 && upper.slice(i, i + opUpper.length) === opUpper) {
      parts.push(value.slice(start, i).trim());
      i += opUpper.length - 1;
      start = i + 1;
    }
  }
  parts.push(value.slice(start).trim());
  return parts.filter(Boolean);
};

const classifyId = (id) => {
  const token = id.trim();
  if (
    token.length === 0 ||
    /^unknown$/i.test(token) ||
    /^unlicensed$/i.test(token) ||
    /^none$/i.test(token) ||
    /^see license in\b/i.test(token)
  ) {
    return 'no-licence';
  }
  if (/\sWITH\s/i.test(token)) {
    return DECISION_IDS.has(token) ? 'needs-decision' : 'forbidden';
  }
  if (ALLOWED_IDS.has(token) || COPYLEFT_ID.test(token)) {
    return 'allowed';
  }
  if (DECISION_IDS.has(token)) {
    return 'needs-decision';
  }
  return 'forbidden';
};

const rank = {
  allowed: 0,
  'needs-decision': 1,
  forbidden: 2,
  'no-licence': 3,
};

const worse = (a, b) => (rank[a] >= rank[b] ? a : b);

const classifyExpr = (raw) => {
  const text = stripOuterParens(String(raw ?? ''));
  if (text.length === 0) return 'no-licence';
  const orParts = splitTop(text, 'OR');
  if (orParts.length > 1) {
    const kinds = orParts.map(classifyExpr);
    const allowedCount = kinds.filter((k) => k === 'allowed').length;
    if (allowedCount === kinds.length) return 'allowed';
    if (allowedCount > 0) return 'needs-decision';
    return kinds.reduce(worse);
  }
  const andParts = splitTop(text, 'AND');
  if (andParts.length > 1) {
    return andParts.map(classifyExpr).reduce(worse);
  }
  return classifyId(text);
};

const parseExceptions = (text) => {
  const map = new Map();
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed.length === 0 || trimmed.startsWith('#')) continue;
    const tab = trimmed.indexOf('\t');
    if (tab <= 0) {
      problems.push(`exceptions-invalid ${trimmed}`);
      continue;
    }
    const name = trimmed.slice(0, tab).trim();
    const license = trimmed.slice(tab + 1).trim();
    if (!name || !license) {
      problems.push(`exceptions-invalid ${trimmed}`);
      continue;
    }
    map.set(`${name}\t${license}`, true);
  }
  return map;
};

const flattenLicenses = (json) => {
  const packages = [];
  if (!json || typeof json !== 'object' || Array.isArray(json)) {
    problems.push('licenses-json-invalid');
    return packages;
  }
  for (const [licenseKey, entries] of Object.entries(json)) {
    if (!Array.isArray(entries)) {
      problems.push(`licenses-json-invalid ${licenseKey}`);
      continue;
    }
    for (const entry of entries) {
      if (!entry || typeof entry !== 'object') continue;
      const name = String(entry.name ?? '');
      const license = String(entry.license ?? licenseKey ?? '');
      const versions = Array.isArray(entry.versions)
        ? entry.versions.map(String)
        : [];
      packages.push({ name, license, versions });
    }
  }
  return packages;
};

const readTreeJson = () => {
  if (jsonPath) {
    return JSON.parse(fs.readFileSync(path.resolve(jsonPath), 'utf8'));
  }
  const result = spawnSync('pnpm', ['licenses', 'list', '--json'], {
    cwd: root,
    encoding: 'utf8',
  });
  if (result.status !== 0) {
    problems.push(
      `pnpm-licenses ${result.stderr?.trim() || result.stdout?.trim() || 'failed'}`,
    );
    return {};
  }
  return JSON.parse(result.stdout);
};

if (!skipFile) {
  const licenseFile = path.join(root, 'LICENSE');
  if (!fs.existsSync(licenseFile)) {
    problems.push('license-file-missing');
  } else {
    const hash = createHash('sha256')
      .update(fs.readFileSync(licenseFile))
      .digest('hex');
    if (hash !== EXPECTED_LICENSE_SHA256) {
      problems.push(`license-file-not-agpl-3.0 ${hash}`);
    }
  }
}

if (!skipTree) {
  let exceptions = new Map();
  if (fs.existsSync(exceptionsPath)) {
    exceptions = parseExceptions(fs.readFileSync(exceptionsPath, 'utf8'));
  }
  let json = {};
  try {
    json = readTreeJson();
  } catch (error) {
    problems.push(`licenses-json-invalid ${error.message}`);
  }
  const packages = flattenLicenses(json);
  for (const pkg of packages) {
    if (!pkg.name) continue;
    if (pkg.name === 'future-of-work') continue;
    if (exceptions.has(`${pkg.name}\t${pkg.license}`)) continue;
    const kind = classifyExpr(pkg.license);
    if (kind === 'allowed') continue;
    const versions = pkg.versions.length ? pkg.versions.join(',') : '?';
    problems.push(`${kind} ${pkg.name}@${versions} ${pkg.license}`);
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
