#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Dependency licence allowlist (Exit Bar H13).
// Reads `pnpm licenses list --json` (prod + dev) unless --licenses-json is set.
// node scripts/ci/check-licenses.mjs [--root .] [--licenses-json path] [--exceptions path] [--texts-dir path] [--skip-file] [--skip-tree]
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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
  'BlueOak-1.0.0',
  'Python-2.0',
  'Unlicense',
  'CC0-1.0',
  'MIT-0',
]);

const COPYLEFT_ID =
  /^(LGPL|AGPL|GPL)(-[0-9]+(\.[0-9]+)*)?(\+|-only|-or-later)?$/i;

const DATA_DOCS_ID = 'CC-BY-4.0';

const LICENSE_FILE_NAMES = [
  'LICENSE',
  'LICENCE',
  'LICENSE.md',
  'LICENCE.md',
  'LICENSE.txt',
  'LICENCE.txt',
  'COPYING',
  'license',
  'licence',
  'license.md',
];

const TITLE_LINE =
  /^(the\s+)?(mit(\s+no\s+attribution)?|apache|isc|bsd\s+[23]-clause|unlicense|blue\s+oak\s+model|cc0\s+1\.0\s+universal|mozilla\s+public|python\s+software\s+foundation|zero-clause\s+bsd|mit-0)(\s+license)?(\s*\(mit\))?(\s+version\s+[\d.]+)?$/i;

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
const defaultTextsDir = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  'license-texts',
);
const textsDir = path.resolve(arg('--texts-dir', defaultTextsDir));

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
    return 'forbidden';
  }
  if (ALLOWED_IDS.has(token) || COPYLEFT_ID.test(token)) {
    return 'allowed';
  }
  if (token === DATA_DOCS_ID) {
    return 'data-docs';
  }
  return 'forbidden';
};

const rank = {
  allowed: 0,
  'data-docs': 1,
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
    if (kinds.some((k) => k === 'allowed')) return 'allowed';
    return kinds.reduce(worse);
  }
  const andParts = splitTop(text, 'AND');
  if (andParts.length > 1) {
    return andParts.map(classifyExpr).reduce(worse);
  }
  return classifyId(text);
};

const globToRegExp = (pattern) => {
  const escaped = pattern
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*');
  return new RegExp(`^${escaped}$`);
};

/**
 * `name@version` pins a waiver to one version. A leading `@scope/` is not a version.
 */
const parsePinned = (pattern) => {
  if (pattern.includes('*')) return { name: pattern, version: null };
  const lastAt = pattern.lastIndexOf('@');
  if (lastAt <= 0) return { name: pattern, version: null };
  const version = pattern.slice(lastAt + 1);
  if (!/^\d/.test(version)) return { name: pattern, version: null };
  return { name: pattern.slice(0, lastAt), version };
};

const parseExceptions = (text) => {
  const waivers = [];
  const dataDocs = new Map();
  const elections = new Map();
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed.length === 0 || trimmed.startsWith('#')) continue;
    const cols = trimmed.split('\t').map((c) => c.trim());
    const kind = cols[0];
    if (kind === 'elect') {
      const name = cols[1];
      const id = cols[2];
      if (!name || !id) {
        problems.push(`exceptions-invalid ${trimmed}`);
        continue;
      }
      elections.set(name, id);
      continue;
    }
    if (kind === 'data-docs') {
      const name = cols[1];
      const license = cols[2];
      const reason = cols[3];
      if (!name || license !== DATA_DOCS_ID || !reason) {
        problems.push(`exceptions-invalid ${trimmed}`);
        continue;
      }
      dataDocs.set(name, license);
      continue;
    }
    if (kind === 'waive') {
      const pattern = cols[1];
      const review = cols[2];
      const reason = cols[3];
      if (!pattern || !review || !reason) {
        problems.push(`exceptions-invalid ${trimmed}`);
        continue;
      }
      const pinned = parsePinned(pattern);
      waivers.push({
        pattern,
        re: globToRegExp(pinned.name),
        exactName: pinned.name,
        pinnedVersion: pinned.version,
        review,
        reason,
      });
      continue;
    }
    problems.push(`exceptions-invalid ${trimmed}`);
  }
  return { waivers, dataDocs, elections };
};

const isWaived = (name, versions, waivers) => {
  const list = versions.length > 0 ? versions : [undefined];
  return list.every((version) =>
    waivers.some((w) => {
      if (w.pinnedVersion) {
        return w.exactName === name && w.pinnedVersion === version;
      }
      return w.re.test(name);
    }),
  );
};

const isCopyrightLine = (line) => {
  const s = line.trim();
  if (/^copyright\s+(\([cC]\)|©)\s+/i.test(s)) return true;
  if (/^copyright\s+\d{4}/i.test(s)) return true;
  if (/^copyright\s+\[yyyy\]/i.test(s)) return true;
  if (/^©\s*\d{4}/.test(s)) return true;
  if (/^\([cC]\)\s*\d{4}/.test(s)) return true;
  return false;
};

const normalizeLicenseText = (text) => {
  const lines = [];
  for (const line of String(text)
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')) {
    if (isCopyrightLine(line)) continue;
    lines.push(line.trimEnd());
  }
  while (
    lines.length > 0 &&
    (lines[0].trim().length === 0 || TITLE_LINE.test(lines[0].trim()))
  ) {
    lines.shift();
  }
  return lines.join(' ').replace(/\s+/g, ' ').trim();
};

const loadAllowedTexts = () => {
  const texts = new Map();
  if (!fs.existsSync(textsDir)) return texts;
  for (const name of fs.readdirSync(textsDir)) {
    if (!name.endsWith('.txt')) continue;
    const id = name.slice(0, -4);
    if (!ALLOWED_IDS.has(id)) continue;
    const abs = path.join(textsDir, name);
    if (!fs.statSync(abs).isFile()) continue;
    texts.set(id, normalizeLicenseText(fs.readFileSync(abs, 'utf8')));
  }
  return texts;
};

const findLicenseFile = (dir) => {
  for (const name of LICENSE_FILE_NAMES) {
    const abs = path.join(dir, name);
    try {
      if (fs.statSync(abs).isFile()) return abs;
    } catch {
      // missing
    }
  }
  return null;
};

const matchLicenseFile = (pkgDirs, allowedTexts) => {
  let sawFile = false;
  for (const dir of pkgDirs) {
    const file = findLicenseFile(dir);
    if (!file) continue;
    sawFile = true;
    const normalized = normalizeLicenseText(fs.readFileSync(file, 'utf8'));
    for (const canonical of allowedTexts.values()) {
      if (normalized === canonical) return 'allowed';
    }
  }
  if (!sawFile) return 'no-licence';
  return 'ambiguous';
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
      const rawPaths = entry.paths;
      const paths = [];
      if (Array.isArray(rawPaths)) {
        for (const p of rawPaths) paths.push(String(p));
      } else if (rawPaths && typeof rawPaths === 'object') {
        for (const p of Object.values(rawPaths)) paths.push(String(p));
      }
      packages.push({
        name,
        license,
        versions,
        paths: paths.map((p) => (path.isAbsolute(p) ? p : path.join(root, p))),
      });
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
  let exceptions = { waivers: [], dataDocs: new Map(), elections: new Map() };
  if (fs.existsSync(exceptionsPath)) {
    exceptions = parseExceptions(fs.readFileSync(exceptionsPath, 'utf8'));
  }
  void exceptions.elections;
  const allowedTexts = loadAllowedTexts();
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
    if (isWaived(pkg.name, pkg.versions, exceptions.waivers)) continue;
    const kind = classifyExpr(pkg.license);
    if (kind === 'allowed') continue;
    if (
      kind === 'data-docs' &&
      exceptions.dataDocs.get(pkg.name) === DATA_DOCS_ID
    ) {
      continue;
    }
    const versions = pkg.versions.length ? pkg.versions.join(',') : '?';
    if (kind === 'no-licence') {
      const fileKind = matchLicenseFile(pkg.paths, allowedTexts);
      if (fileKind === 'allowed') continue;
      problems.push(`${fileKind} ${pkg.name}@${versions} ${pkg.license}`);
      continue;
    }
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
