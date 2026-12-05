#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Log-line schema check (ADR-0026, Exit Bar H9).
// node scripts/check-log-schema.mjs [--root .] [--logger src/lib/server/log/logger.ts]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const REQUIRED = ['time', 'level', 'msg', 'requestId', 'env'];
const OPTIONAL = new Set(['sha', 'data']);
const ALLOWED = new Set([...REQUIRED, ...OPTIONAL]);
const FORBIDDEN = new Set(['ts']);
const DEFAULT_LOGGER = 'src/lib/server/log/logger.ts';

const arg = (flag, fallback) => {
  const i = process.argv.indexOf(flag);
  const value = i > 0 ? process.argv[i + 1] : undefined;
  return value && !value.startsWith('--') ? value : fallback;
};

const root = path.resolve(arg('--root', '.'));
const loggerPath = path.resolve(root, arg('--logger', DEFAULT_LOGGER));
const scriptRepo = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
);

function loadTypescript() {
  for (const base of [root, scriptRepo]) {
    try {
      return createRequire(path.join(base, 'package.json'))('typescript');
    } catch {
      // A fixture root has no install. The repo that contains this script does.
    }
  }
  console.log('typescript not found');
  process.exit(1);
}

const ts = loadTypescript();
const problems = [];

if (!fs.existsSync(loggerPath)) {
  problems.push(`logger missing: ${path.relative(root, loggerPath)}`);
}

function isWriteFunction(node) {
  if (ts.isFunctionDeclaration(node) && node.name?.text === 'write') {
    return true;
  }
  return (
    ts.isVariableDeclaration(node) &&
    ts.isIdentifier(node.name) &&
    node.name.text === 'write' &&
    node.initializer !== undefined &&
    (ts.isArrowFunction(node.initializer) ||
      ts.isFunctionExpression(node.initializer))
  );
}

function propertyName(prop) {
  if (ts.isSpreadAssignment(prop)) {
    return '*';
  }
  if (
    !ts.isPropertyAssignment(prop) &&
    !ts.isShorthandPropertyAssignment(prop)
  ) {
    return undefined;
  }
  const name = prop.name;
  if (ts.isIdentifier(name)) {
    return name.text;
  }
  if (ts.isStringLiteral(name) || ts.isNumericLiteral(name)) {
    return name.text;
  }
  return undefined;
}

const envelopeKeys = [];
const assignedKeys = new Set();
let writeCount = 0;

function visit(node, inWrite) {
  if (isWriteFunction(node)) {
    writeCount += 1;
    ts.forEachChild(node, (child) => visit(child, true));
    return;
  }
  if (inWrite && ts.isObjectLiteralExpression(node)) {
    const keys = [];
    for (const prop of node.properties) {
      const name = propertyName(prop);
      if (name === undefined) {
        continue;
      }
      keys.push(name);
    }
    if (keys.includes('level') || keys.includes('msg')) {
      envelopeKeys.push(keys);
    }
  }
  if (
    inWrite &&
    ts.isBinaryExpression(node) &&
    node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
    ts.isPropertyAccessExpression(node.left) &&
    ts.isIdentifier(node.left.expression) &&
    node.left.expression.text === 'line'
  ) {
    assignedKeys.add(node.left.name.text);
  }
  ts.forEachChild(node, (child) => visit(child, inWrite));
}

if (fs.existsSync(loggerPath)) {
  const source = fs.readFileSync(loggerPath, 'utf8');
  const sf = ts.createSourceFile(
    loggerPath,
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS,
  );
  visit(sf, false);
}

if (writeCount === 0) {
  problems.push('write() not found');
}

if (envelopeKeys.length === 0) {
  problems.push('no log envelope object in write()');
}

for (const keys of envelopeKeys) {
  if (keys.includes('*')) {
    problems.push('spread in log envelope');
  }
  for (const key of REQUIRED) {
    if (!keys.includes(key)) {
      problems.push(`missing ${key}`);
    }
  }
  for (const key of keys) {
    if (key === '*') {
      continue;
    }
    if (FORBIDDEN.has(key)) {
      problems.push(`forbidden ${key}`);
    } else if (!ALLOWED.has(key)) {
      problems.push(`unknown ${key}`);
    }
  }
}

for (const key of assignedKeys) {
  if (FORBIDDEN.has(key)) {
    problems.push(`forbidden ${key}`);
  } else if (!ALLOWED.has(key)) {
    problems.push(`unknown ${key}`);
  }
}

const unique = [...new Set(problems)];
for (const line of unique) {
  console.log(line);
}
if (unique.length) {
  process.exitCode = 1;
} else {
  console.log('OK');
}
