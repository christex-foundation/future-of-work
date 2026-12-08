#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Exit Bar A7. Falling counts for explicit `any`, TS suppressions, and
// exactOptionalPropertyTypes. @ts-ignore and @ts-nocheck are banned.
// node scripts/ci/check-ts-ratchet.mjs [--root .] [--baseline path]
//   [--skip-eopt] [--eopt-from path]
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const KEYS = ['any', 'suppressions', 'exactOptionalPropertyTypes'];

const EXT = new Set(['.ts', '.tsx', '.mts', '.cts']);
const SKIP_DIR = new Set(['.git', '.next', 'coverage', 'node_modules', 'out']);
const ANY_SKIP_PREFIX = ['src/sldtp/', 'tests/', 'src/generated/'];

const TYPE_ANY = /(?:[:<,&|(=]\s*|\bas\s+)any\b|\bany(?=\s*[[|&>,);])/g;
const DIRECTIVE = /(?:\/\/|\/\*)\*?\s*@ts-(expect-error|ignore|nocheck)\b(.*)$/;

const arg = (flag, fallback) => {
  const i = process.argv.indexOf(flag);
  const value = i > 0 ? process.argv[i + 1] : undefined;
  return value && !value.startsWith('--') ? value : fallback;
};

const hasFlag = (flag) => process.argv.includes(flag);

const root = path.resolve(arg('--root', '.'));
const baselineRel = arg('--baseline', 'scripts/ci/ts-ratchet-baseline.json');
const eoptFrom = arg('--eopt-from', '');
const skipEopt = hasFlag('--skip-eopt') && !eoptFrom;

const problems = [];
const reminders = [];

const rel = (abs) => path.relative(root, abs).split(path.sep).join('/');

const skipRel = (file) => {
  const parts = file.split('/');
  if (parts.includes('node_modules') || parts.includes('.git')) return true;
  if (file === 'src/generated' || file.startsWith('src/generated/')) {
    return true;
  }
  return SKIP_DIR.has(parts[0]);
};

const skipAny = (file) => ANY_SKIP_PREFIX.some((p) => file.startsWith(p));

const walk = (dir, out) => {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    const file = rel(abs);
    if (skipRel(file)) continue;
    if (entry.isDirectory()) walk(abs, out);
    else if (EXT.has(path.extname(entry.name))) out.push(file);
  }
};

const mask = (src, maskComments) => {
  let out = '';
  let i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i];
    const n1 = src[i + 1];
    if (maskComments && c === '/' && n1 === '/') {
      out += '  ';
      i += 2;
      while (i < n && src[i] !== '\n') {
        out += ' ';
        i += 1;
      }
      continue;
    }
    if (maskComments && c === '/' && n1 === '*') {
      out += '  ';
      i += 2;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) {
        out += src[i] === '\n' ? '\n' : ' ';
        i += 1;
      }
      if (i < n) {
        out += '  ';
        i += 2;
      }
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      const q = c;
      out += ' ';
      i += 1;
      while (i < n) {
        if (src[i] === '\\') {
          out += '  ';
          i += 2;
          continue;
        }
        if (src[i] === q) {
          out += ' ';
          i += 1;
          break;
        }
        out += src[i] === '\n' ? '\n' : ' ';
        i += 1;
      }
      continue;
    }
    out += c;
    i += 1;
  }
  return out;
};

const countAny = (text) => {
  const matches = mask(text, true).match(TYPE_ANY);
  return matches ? matches.length : 0;
};

const scanDirectives = (file, text) => {
  let expectError = 0;
  const lines = mask(text, false).split(/\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const match = (lines[i] ?? '').match(DIRECTIVE);
    if (!match) continue;
    const kind = match[1];
    const rest = (match[2] ?? '').replace(/\*\/.*$/, '').trim();
    const loc = `${file}:${i + 1}`;
    if (kind === 'ignore') {
      problems.push(`ts-ignore ${loc}`);
      continue;
    }
    if (kind === 'nocheck') {
      problems.push(`ts-nocheck ${loc}`);
      continue;
    }
    if (!/[A-Za-z0-9]/.test(rest)) {
      problems.push(`ts-expect-error-no-reason ${loc}`);
      continue;
    }
    expectError += 1;
  }
  return expectError;
};

const readBaseline = () => {
  const abs = path.resolve(root, baselineRel);
  if (!fs.existsSync(abs)) {
    problems.push(`baseline-missing ${baselineRel}`);
    return null;
  }
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(abs, 'utf8'));
  } catch {
    problems.push(`baseline-invalid ${baselineRel}`);
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    problems.push(`baseline-invalid ${baselineRel}`);
    return null;
  }
  for (const key of KEYS) {
    const value = parsed[key];
    if (!Number.isInteger(value) || value < 0) {
      problems.push(`baseline-invalid ${key}`);
    }
  }
  return parsed;
};

const countEopt = () => {
  if (skipEopt) return null;
  if (eoptFrom) {
    const abs = path.resolve(eoptFrom);
    if (!fs.existsSync(abs)) {
      problems.push(`eopt-from-missing ${eoptFrom}`);
      return 0;
    }
    const text = fs.readFileSync(abs, 'utf8');
    return (text.match(/error TS\d+/g) ?? []).length;
  }
  const tscJs = path.join(root, 'node_modules/typescript/lib/tsc.js');
  if (!fs.existsSync(tscJs)) {
    problems.push('missing-typescript');
    return 0;
  }
  const result = spawnSync(
    process.execPath,
    [
      tscJs,
      '--noEmit',
      '--pretty',
      'false',
      '--incremental',
      'false',
      '--exactOptionalPropertyTypes',
    ],
    { cwd: root, encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 },
  );
  if (result.error) {
    problems.push(`tsc ${result.error.message}`);
    return 0;
  }
  const text = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  const count = (text.match(/error TS\d+/g) ?? []).length;
  if (result.status !== 0 && result.status !== 1 && result.status !== 2) {
    const detail = text.trim() || 'failed';
    problems.push(`tsc-exit ${result.status} ${detail.slice(0, 200)}`);
    return 0;
  }
  if (result.status !== 0 && count === 0) {
    const detail = text.trim() || 'failed';
    problems.push(`tsc-exit ${result.status} ${detail.slice(0, 200)}`);
    return 0;
  }
  return count;
};

const files = [];
walk(root, files);

let anyCount = 0;
let suppressions = 0;
for (const file of files) {
  const abs = path.join(root, file);
  const buf = fs.readFileSync(abs);
  if (buf.includes(0)) continue;
  const text = buf.toString('utf8');
  suppressions += scanDirectives(file, text);
  if (!skipAny(file)) anyCount += countAny(text);
}

const eopt = countEopt();
const baseline = readBaseline();

const measured = {
  any: anyCount,
  suppressions,
  exactOptionalPropertyTypes: eopt,
};

if (baseline && problems.length === 0) {
  for (const key of KEYS) {
    if (key === 'exactOptionalPropertyTypes' && skipEopt) continue;
    const got = measured[key];
    const cap = baseline[key];
    if (got > cap) {
      problems.push(`ratchet-rose ${key} ${cap} -> ${got}`);
    } else if (got < cap) {
      reminders.push(`lower the baseline: ${key} ${cap} -> ${got}`);
    }
  }
}

for (const line of reminders) console.log(line);
if (problems.length) {
  for (const line of problems) console.log(line);
  process.exitCode = 1;
} else {
  const parts = [`any=${anyCount}`, `suppressions=${suppressions}`];
  if (!skipEopt) parts.push(`exactOptionalPropertyTypes=${eopt}`);
  console.log(`OK ${parts.join(' ')}`);
}
