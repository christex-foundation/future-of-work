#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import fs from 'node:fs';

const command = process.argv[2];

const fail = (message) => {
  process.stderr.write(`${message}\n`);
  process.exit(1);
};

const TITLE_RE =
  /^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert|ops)(\([A-Za-z0-9][A-Za-z0-9._/-]*\))?(!)?: .+/;

const SUCCESS = 'success';
const FAILURE = 'failure';
const CANCELLED = 'cancelled';

const isDocsPath = (file) => file.endsWith('.md');

const readPaths = () => {
  if (process.env.CHANGED_FILES !== undefined) {
    return process.env.CHANGED_FILES.split('\n').filter(Boolean);
  }
  const buf = fs.readFileSync(0);
  if (buf.length === 0) return [];
  const text = buf.toString('utf8');
  const parts = text.includes('\0') ? text.split('\0') : text.split('\n');
  return parts.map((p) => p.replace(/^\.\//, '')).filter(Boolean);
};

const docsOnly = (files) => files.length > 0 && files.every(isDocsPath);

const allowedMainHead = (head) =>
  head === 'develop' || /^hotfix\/.+$/.test(head) || /^ops\/.+$/.test(head);

const directNames = (pkg) => {
  const names = new Set();
  for (const key of ['dependencies', 'devDependencies']) {
    const block = pkg[key];
    if (!block || typeof block !== 'object' || Array.isArray(block)) continue;
    for (const name of Object.keys(block)) names.add(name);
  }
  return names;
};

const newDirectDeps = (basePkg, headPkg) => {
  const base = directNames(basePkg);
  const added = [];
  for (const name of directNames(headPkg)) {
    if (!base.has(name)) added.push(name);
  }
  added.sort();
  return added;
};

const parseJsonFile = (filePath) => {
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    fail(`invalid-json ${filePath}`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    fail(`invalid-json ${filePath}`);
  }
  return parsed;
};

const requiredWhen = {
  check: ({ docsOnly: onlyDocs, eventName }) =>
    eventName !== 'schedule' && !onlyDocs,
  audit: ({ docsOnly: onlyDocs, eventName }) =>
    eventName !== 'schedule' && !onlyDocs,
  image: ({ docsOnly: onlyDocs, eventName, ref }) =>
    eventName !== 'schedule' &&
    !onlyDocs &&
    (eventName === 'pull_request' || ref === 'refs/heads/develop'),
  gitleaks: ({ docsOnly: onlyDocs, eventName }) =>
    eventName !== 'schedule' && !onlyDocs,
  semgrep: ({ docsOnly: onlyDocs, eventName }) =>
    eventName !== 'schedule' && !onlyDocs,
  ruleset: () => true,
  hygiene: ({ eventName }) => eventName === 'pull_request',
  policy: () => true,
  csp: ({ docsOnly: onlyDocs, eventName }) =>
    eventName !== 'schedule' && !onlyDocs,
  bundle: ({ docsOnly: onlyDocs, eventName }) =>
    eventName !== 'schedule' && !onlyDocs,
  'acceptance-regression': ({ docsOnly: onlyDocs, eventName }) =>
    eventName !== 'schedule' && !onlyDocs,
  'diff-coverage': ({ docsOnly: onlyDocs, eventName }) =>
    eventName !== 'schedule' && !onlyDocs,
};

const aggregate = (input) => {
  if (input.changes !== SUCCESS) {
    return { ok: false, reason: `changes is ${input.changes}` };
  }
  const ctx = {
    docsOnly: input.docsOnly,
    eventName: input.eventName,
    ref: input.ref,
  };
  for (const [id, when] of Object.entries(requiredWhen)) {
    const result = input[id];
    const required = when(ctx);
    if (required) {
      if (result !== SUCCESS) {
        return {
          ok: false,
          reason: `${id} is ${result}, required success`,
        };
      }
    } else if (result === FAILURE || result === CANCELLED) {
      return { ok: false, reason: `${id} is ${result}` };
    }
  }
  return { ok: true, reason: 'ok' };
};

if (command === 'docs-only') {
  const value = docsOnly(readPaths()) ? 'true' : 'false';
  const line = `docs_only=${value}\n`;
  const flag = process.argv.indexOf('--github-output');
  if (flag >= 0) {
    const out = process.argv[flag + 1];
    if (!out || out.startsWith('--')) fail('missing --github-output path');
    fs.appendFileSync(out, line);
  }
  process.stdout.write(line);
  process.exit(0);
}

if (command === 'pr-title') {
  const title = (process.env.PR_TITLE ?? '').trim();
  if (!TITLE_RE.test(title)) fail('pr-title');
  process.exit(0);
}

if (command === 'head-branch') {
  const base = process.env.BASE_REF ?? '';
  const head = process.env.HEAD_REF ?? '';
  if (base === 'main' && !allowedMainHead(head)) fail('head-branch');
  process.exit(0);
}

if (command === 'deps-approved') {
  const basePath = process.argv[3];
  const headPath = process.argv[4];
  if (!basePath || !headPath) fail('deps-approved usage');
  const added = newDirectDeps(parseJsonFile(basePath), parseJsonFile(headPath));
  const labels = new Set(
    (process.env.PR_LABELS ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );
  if (added.length > 0 && !labels.has('deps-approved')) {
    fail(`deps-approved missing for ${added.join(', ')}`);
  }
  process.exit(0);
}

if (command === 'aggregate') {
  const result = aggregate({
    changes: process.env.CHANGES_RESULT ?? '',
    docsOnly: process.env.DOCS_ONLY === 'true',
    eventName: process.env.EVENT_NAME ?? '',
    ref: process.env.REF ?? '',
    check: process.env.CHECK_RESULT ?? '',
    audit: process.env.AUDIT_RESULT ?? '',
    image: process.env.IMAGE_RESULT ?? '',
    gitleaks: process.env.GITLEAKS_RESULT ?? '',
    semgrep: process.env.SEMGREP_RESULT ?? '',
    ruleset: process.env.RULESET_RESULT ?? '',
    hygiene: process.env.HYGIENE_RESULT ?? '',
    policy: process.env.POLICY_RESULT ?? '',
    csp: process.env.CSP_RESULT ?? '',
    bundle: process.env.BUNDLE_RESULT ?? '',
    'acceptance-regression': process.env.ACCEPTANCE_REGRESSION_RESULT ?? '',
    'diff-coverage': process.env.DIFF_COVERAGE_RESULT ?? '',
  });
  if (!result.ok) fail(result.reason);
  process.stdout.write(`${result.reason}\n`);
  process.exit(0);
}

fail('unknown command');
