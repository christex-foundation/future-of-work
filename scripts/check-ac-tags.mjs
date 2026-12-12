#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Fail when a test title carries more than one [AC:…] tag.
// Tick (scripts/tick.ts parseJunit) joins JUnit classname + name, and both
// Playwright 1.65 and Vitest 5 put ancestor describe titles in that pair.
// node scripts/check-ac-tags.mjs [--root .]
import fs from 'node:fs';
import path from 'node:path';

const arg = (flag, fallback) => {
  const i = process.argv.indexOf(flag);
  const value = i > 0 ? process.argv[i + 1] : undefined;
  return value && !value.startsWith('--') ? value : fallback;
};

const root = path.resolve(arg('--root', '.'));

const SKIP_DIR = new Set([
  '.git',
  '.next',
  'coverage',
  'node_modules',
  'out',
  'src/generated',
  'test-results',
]);

const TEST_FILE = /\.(?:spec|test)\.[cm]?[jt]sx?$/;
const SKIP_MOD = new Set([
  'afterAll',
  'afterEach',
  'beforeAll',
  'beforeEach',
  'configure',
  'expect',
  'extend',
  'info',
  'setTimeout',
  'slow',
  'step',
  'use',
]);

/** Same ID shape as scripts/parse-ac.ts. */
const AC_ID = '([A-Za-z][A-Za-z0-9]*(?:-[A-Za-z0-9]+)*)';
const AC_SCOPED_RE = new RegExp(`\\[AC:#(\\d+)/${AC_ID}\\]`, 'g');
const AC_BARE_RE = new RegExp(`\\[AC:${AC_ID}\\]`, 'g');
const CALLEES = ['test.describe', 'describe', 'test', 'it'];

const rel = (abs) => path.relative(root, abs).split(path.sep).join('/');

const skipRel = (file) => {
  const parts = file.split('/');
  if (parts.includes('node_modules') || parts.includes('.git')) return true;
  if (file === 'src/generated' || file.startsWith('src/generated/')) {
    return true;
  }
  return SKIP_DIR.has(parts[0]);
};

const walk = (dir, out) => {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    const file = rel(abs);
    if (skipRel(file)) continue;
    if (entry.isDirectory()) {
      walk(abs, out);
      continue;
    }
    if (TEST_FILE.test(entry.name)) out.push(file);
  }
};

const lineNo = (src, index) => {
  let line = 1;
  for (let i = 0; i < index; i++) {
    if (src.charCodeAt(i) === 10) line++;
  }
  return line;
};

const prevCode = (src, i) => {
  let j = i - 1;
  while (j >= 0 && /\s/.test(src[j] ?? '')) j--;
  return j < 0 ? undefined : src[j];
};

const skipRegex = (src, i) => {
  let charset = false;
  for (let j = i + 1; j < src.length; j++) {
    const c = src[j];
    if (c === '\n') return j;
    if (c === '\\') {
      j++;
      continue;
    }
    if (charset) {
      if (c === ']') charset = false;
      continue;
    }
    if (c === '[') {
      charset = true;
      continue;
    }
    if (c === '/') {
      j++;
      while (/[gimsuyv]/.test(src[j] ?? '')) j++;
      return j;
    }
  }
  return src.length;
};

const isRegexStart = (src, i) => {
  if (src[i] !== '/') return false;
  if (src[i + 1] === '/' || src[i + 1] === '*') return false;
  const prev = prevCode(src, i);
  if (prev === undefined) return true;
  return !/[\w$)'\]]/.test(prev);
};

const matchPair = (src, open, closer) => {
  const opener = src[open];
  let depth = 0;
  let quote = null;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (quote) {
      if (c === '\\') {
        i++;
        continue;
      }
      if (c === quote) quote = null;
      continue;
    }
    if (isRegexStart(src, i)) {
      i = skipRegex(src, i) - 1;
      continue;
    }
    if (c === "'" || c === '"' || c === '`') {
      quote = c;
      continue;
    }
    if (c === opener) depth++;
    else if (c === closer) {
      depth--;
      if (depth === 0) return i + 1;
    }
  }
  return -1;
};

const skipWs = (src, i) => {
  while (i < src.length && /\s/.test(src[i] ?? '')) i++;
  return i;
};

const readQuoted = (src, i) => {
  const q = src[i];
  if (q !== "'" && q !== '"' && q !== '`') return null;
  let j = i + 1;
  let out = '';
  while (j < src.length) {
    const c = src[j];
    if (c === '\\') {
      out += src[j + 1] ?? '';
      j += 2;
      continue;
    }
    if (c === q) return { value: out, end: j + 1 };
    out += c;
    j++;
  }
  return null;
};

const unquote = (arg) => {
  const t = arg.trim();
  if (
    (t.startsWith("'") && t.endsWith("'")) ||
    (t.startsWith('"') && t.endsWith('"')) ||
    (t.startsWith('`') && t.endsWith('`'))
  ) {
    return t.slice(1, -1);
  }
  return null;
};

const splitArgs = (src) => {
  const args = [];
  let depth = 0;
  let current = '';
  let quote = null;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quote) {
      current += c;
      if (c === '\\') {
        current += src[++i] ?? '';
        continue;
      }
      if (c === quote) quote = null;
      continue;
    }
    if (c === "'" || c === '"' || c === '`') {
      quote = c;
      current += c;
      continue;
    }
    if (c === '(' || c === '{' || c === '[') {
      depth++;
      current += c;
      continue;
    }
    if (c === ')' || c === '}' || c === ']') {
      depth--;
      current += c;
      continue;
    }
    if (c === ',' && depth === 0) {
      const t = current.trim();
      if (t) args.push(t);
      current = '';
      continue;
    }
    current += c;
  }
  const t = current.trim();
  if (t) args.push(t);
  return args;
};

const tagFromArg = (arg) => {
  const lit = unquote(arg);
  if (lit !== null) return `[AC:${lit}]`;
  return '[AC:Z1]';
};

/**
 * Expand `${ac(…)}` / `${journey(…)}` the way titles look after helpers run,
 * so tag counts match Tick reading JUnit names.
 */
const expandTitle = (title) =>
  title
    .replace(/\$\{ac\(([\s\S]*?)\)\}/g, (_, args) =>
      splitArgs(args).map(tagFromArg).join(''),
    )
    .replace(/\$\{journey\(([\s\S]*?)\)\}/g, (_, args) =>
      splitArgs(args)
        .map((arg, i) => (i === 0 ? '[AC:#242/J0]' : tagFromArg(arg)))
        .join(''),
    );

const acTags = (title) => {
  const expanded = expandTitle(title);
  const tags = [];
  for (const match of expanded.matchAll(AC_SCOPED_RE)) tags.push(match[0]);
  const rest = expanded.replaceAll(
    new RegExp(`\\[AC:#\\d+/${AC_ID}\\]`, 'g'),
    '',
  );
  for (const match of rest.matchAll(AC_BARE_RE)) tags.push(match[0]);
  return tags;
};

const skipCallMods = (mods) => mods.some((mod) => SKIP_MOD.has(mod));

const wordChar = (c) => c !== undefined && /[\w$]/.test(c);

const parseTitleArg = (src, openParen) => {
  let i = skipWs(src, openParen + 1);
  let quoted = readQuoted(src, i);
  if (!quoted) {
    if (src.startsWith('true', i) || src.startsWith('false', i)) {
      i = skipWs(src, i + (src.startsWith('true', i) ? 4 : 5));
      if (src[i] === ',') i = skipWs(src, i + 1);
      quoted = readQuoted(src, i);
    } else if (src[i] === '{') {
      const end = matchPair(src, i, '}');
      if (end < 0) return null;
      i = skipWs(src, end);
      if (src[i] === ',') i = skipWs(src, i + 1);
      quoted = readQuoted(src, i);
    }
  }
  if (!quoted) return null;
  const callEnd = matchPair(src, openParen, ')');
  if (callEnd < 0) return null;
  return { title: quoted.value, callEnd };
};

const readCallAt = (src, i) => {
  if (wordChar(src[i - 1])) return null;
  const callee = CALLEES.find((name) => src.startsWith(name, i));
  if (callee === undefined) return null;
  let j = i + callee.length;
  const next = src[j];
  if (next !== '.' && next !== '(' && !/\s/.test(next ?? '')) return null;
  const mods = [];
  while (src[j] === '.') {
    j++;
    let mod = '';
    while (wordChar(src[j])) {
      mod += src[j];
      j++;
    }
    if (mod.length === 0) return null;
    mods.push(mod);
  }
  if (skipCallMods(mods)) return { skipTo: j };
  j = skipWs(src, j);
  if (src[j] !== '(') return null;
  const parsed = parseTitleArg(src, j);
  if (!parsed) return { skipTo: j + 1 };
  const isDescribe = callee === 'describe' || callee === 'test.describe';
  return {
    call: {
      kind: isDescribe ? 'describe' : 'test',
      title: parsed.title,
      line: lineNo(src, i),
      start: i,
      callEnd: parsed.callEnd,
    },
  };
};

const findCalls = (src) => {
  const calls = [];
  let i = 0;
  let quote = null;
  let lineComment = false;
  let blockComment = false;
  while (i < src.length) {
    const c = src[i];
    if (lineComment) {
      if (c === '\n') lineComment = false;
      i++;
      continue;
    }
    if (blockComment) {
      if (c === '*' && src[i + 1] === '/') {
        blockComment = false;
        i += 2;
        continue;
      }
      i++;
      continue;
    }
    if (quote) {
      if (c === '\\') {
        i += 2;
        continue;
      }
      if (c === quote) quote = null;
      i++;
      continue;
    }
    if (c === '/' && src[i + 1] === '/') {
      lineComment = true;
      i += 2;
      continue;
    }
    if (c === '/' && src[i + 1] === '*') {
      blockComment = true;
      i += 2;
      continue;
    }
    if (isRegexStart(src, i)) {
      i = skipRegex(src, i);
      continue;
    }
    if (c === "'" || c === '"' || c === '`') {
      quote = c;
      i++;
      continue;
    }
    const found = readCallAt(src, i);
    if (found?.call) {
      calls.push(found.call);
      i += 1;
      continue;
    }
    if (found?.skipTo) {
      i = found.skipTo;
      continue;
    }
    i++;
  }
  return calls;
};

const testsOf = (src) => {
  const calls = findCalls(src);
  const stack = [];
  const tests = [];
  for (const call of calls) {
    while (stack.length > 0 && call.start >= (stack.at(-1)?.callEnd ?? 0)) {
      stack.pop();
    }
    if (call.kind === 'describe') {
      stack.push(call);
      continue;
    }
    const combined = [...stack.map((entry) => entry.title), call.title].join(
      ' ',
    );
    tests.push({
      line: call.line,
      title: combined,
      tags: acTags(combined),
    });
  }
  return tests;
};

const files = [];
walk(root, files);
const problems = [];

for (const file of files) {
  const src = fs.readFileSync(path.join(root, file), 'utf8');
  const tests = testsOf(src);
  for (const test of tests) {
    if (test.tags.length > 1) {
      problems.push(
        `${file}:${test.line}: ${test.title}\n  tags: ${test.tags.join(' ')}`,
      );
    }
  }
}

if (problems.length > 0) {
  console.log(
    `tests with more than one [AC:] tag (${problems.length}):\n${problems.join('\n')}`,
  );
  process.exitCode = 1;
} else {
  console.log('OK');
}
