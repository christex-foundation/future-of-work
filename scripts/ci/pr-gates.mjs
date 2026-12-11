#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PART_OF_RE = /Part of #\d+/;
const CLOSING_RE = /\b(close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+#\d+/i;

const fail = (message) => {
  process.stderr.write(`${message}\n`);
  process.exit(1);
};

const escapeRe = (value) => value.replace(/[|\\{}()[\]^$+.*?]/g, '\\$&');

const unquote = (value) => {
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }
  return value;
};

const globToRegExp = (glob) => {
  let source = '^';
  let i = 0;
  while (i < glob.length) {
    if (glob.startsWith('**/', i)) {
      source += '(?:.+/)?';
      i += 3;
    } else if (glob.startsWith('**', i) && i + 2 === glob.length) {
      source += '.*';
      i += 2;
    } else if (glob[i] === '*') {
      source += '[^/]*';
      i += 1;
    } else if (glob[i] === '?') {
      source += '[^/]';
      i += 1;
    } else {
      source += escapeRe(glob[i] ?? '');
      i += 1;
    }
  }
  return new RegExp(`${source}$`);
};

const matchGlob = (file, glob) => globToRegExp(glob).test(file);

const parseGatesYml = (text) => {
  const gates = [];
  let current = null;
  let section = null;
  let seenKey = false;

  for (const raw of text.split(/\r?\n/)) {
    const trimmed = raw.trim();
    if (trimmed === '' || trimmed.startsWith('#')) continue;
    if (trimmed === 'gates:') {
      seenKey = true;
      continue;
    }
    if (!seenKey) throw new Error('gates.yml: missing gates key');
    if (trimmed === '- paths:') {
      current = { paths: [], labels: [] };
      gates.push(current);
      section = 'paths';
      continue;
    }
    if (trimmed === 'labels:') {
      if (!current) throw new Error('gates.yml: labels before paths');
      section = 'labels';
      continue;
    }
    if (
      trimmed.startsWith('- ') &&
      (section === 'paths' || section === 'labels')
    ) {
      const value = unquote(trimmed.slice(2).trim());
      if (!value) throw new Error('gates.yml: empty list item');
      current[section].push(value);
      continue;
    }
    throw new Error(`gates.yml: unexpected line: ${trimmed}`);
  }

  if (gates.length === 0) throw new Error('gates.yml: no gates');
  for (const gate of gates) {
    if (gate.paths.length === 0)
      throw new Error('gates.yml: gate missing paths');
    if (gate.labels.length === 0)
      throw new Error('gates.yml: gate missing labels');
  }
  return gates;
};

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

const parseLabels = (value) =>
  (value ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

const evaluate = ({ files, labels, body, gates }) => {
  const failures = [];
  if (!PART_OF_RE.test(body)) {
    failures.push({ kind: 'missing-part-of' });
  }
  const closing = body.match(CLOSING_RE);
  if (closing?.[0]) {
    failures.push({ kind: 'closing-keyword', match: closing[0] });
  }
  const labelSet = new Set(labels);
  for (const gate of gates) {
    const matched = files
      .filter((file) => gate.paths.some((glob) => matchGlob(file, glob)))
      .sort();
    if (matched.length === 0) continue;
    if (!gate.labels.some((name) => labelSet.has(name))) {
      failures.push({
        kind: 'missing-label',
        labels: gate.labels,
        paths: matched,
      });
    }
  }
  return failures;
};

const formatFailure = (failure) => {
  if (failure.kind === 'missing-part-of') return 'missing Part of #N';
  if (failure.kind === 'closing-keyword') {
    return `closing keyword ${failure.match}`;
  }
  return `missing label ${failure.labels.join(' or ')} (paths: ${failure.paths.join(', ')})`;
};

const gitRun = (cwd, args, input = undefined) =>
  spawnSync('git', args, { cwd, encoding: 'utf8', input });

const reachable = (cwd, sha) =>
  Boolean(sha) &&
  gitRun(cwd, ['cat-file', '-e', `${sha}^{commit}`]).status === 0;

const mergeBase = (cwd, a, b) => {
  const result = gitRun(cwd, ['merge-base', a, b]);
  if (result.status !== 0) return null;
  return result.stdout.trim() || null;
};

const diffNames = (cwd, from, to) => {
  const result = gitRun(cwd, ['diff', '--name-only', '-z', from, to]);
  if (result.status !== 0) return null;
  return result.stdout.split('\0').filter(Boolean);
};

const patchId = (cwd, from, to, file) => {
  const diff = gitRun(cwd, ['diff', from, to, '--', file]);
  if (diff.status !== 0) return null;
  const id = gitRun(cwd, ['patch-id', '--stable'], diff.stdout);
  if (id.status !== 0) return null;
  return (id.stdout.split(/\s/)[0] ?? '').trim();
};

/**
 * Compare merge-base...before vs merge-base...after per gated file.
 * Incomparable diffs fail closed: drop every present approval label.
 */
const labelsToRemove = ({ cwd, before, after, base, present, gates }) => {
  const approval = [...new Set(gates.flatMap((gate) => gate.labels))];
  const presentApproval = present
    .filter((name) => approval.includes(name))
    .sort();
  const dropAll = (reason) => {
    process.stderr.write(`${reason}\n`);
    return presentApproval;
  };
  if (
    !reachable(cwd, before) ||
    !reachable(cwd, after) ||
    !reachable(cwd, base)
  ) {
    return dropAll('incomparable: commit unreachable');
  }
  const mbBefore = mergeBase(cwd, base, before);
  const mbAfter = mergeBase(cwd, base, after);
  if (!mbBefore || !mbAfter) return dropAll('incomparable: merge-base failed');
  const namesBefore = diffNames(cwd, mbBefore, before);
  const namesAfter = diffNames(cwd, mbAfter, after);
  if (!namesBefore || !namesAfter) return dropAll('incomparable: diff failed');

  const remove = new Set();
  for (const gate of gates) {
    if (!gate.labels.some((name) => present.includes(name))) continue;
    const candidates = [...new Set([...namesBefore, ...namesAfter])].filter(
      (file) => gate.paths.some((glob) => matchGlob(file, glob)),
    );
    for (const file of candidates) {
      const left = patchId(cwd, mbBefore, before, file);
      const right = patchId(cwd, mbAfter, after, file);
      if (left === null || right === null) {
        return dropAll('incomparable: patch-id failed');
      }
      if (left !== right) {
        for (const name of gate.labels) {
          if (present.includes(name)) remove.add(name);
        }
        break;
      }
    }
  }
  return [...remove].sort();
};

const argValue = (flag, fallback) => {
  const i = process.argv.indexOf(flag);
  const value = i >= 0 ? process.argv[i + 1] : undefined;
  return value && !value.startsWith('--') ? value : fallback;
};

const loadGates = () => {
  const repoRoot = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../..',
  );
  const configPath = path.resolve(
    argValue('--config', path.join(repoRoot, '.github/gates.yml')),
  );
  try {
    return parseGatesYml(fs.readFileSync(configPath, 'utf8'));
  } catch (error) {
    fail(error instanceof Error ? error.message : 'gates.yml: invalid');
  }
};

const runCheck = (gates) => {
  const failures = evaluate({
    files: readPaths(),
    labels: parseLabels(process.env.PR_LABELS),
    body: process.env.PR_BODY ?? '',
    gates,
  });
  if (failures.length === 0) return;
  for (const failure of failures) {
    process.stderr.write(`${formatFailure(failure)}\n`);
  }
  process.exit(1);
};

const deleteLabel = (repo, number, name) => {
  const result = spawnSync(
    'gh',
    [
      'api',
      '-X',
      'DELETE',
      `repos/${repo}/issues/${number}/labels/${encodeURIComponent(name)}`,
    ],
    { encoding: 'utf8' },
  );
  if (result.status !== 0) {
    fail(
      `failed to remove ${name}: ${(result.stderr || result.stdout).trim()}`,
    );
  }
};

const runInvalidate = (gates) => {
  const cwd = path.resolve(argValue('--repo', '.'));
  const printOnly = process.argv.includes('--print');
  const remove = labelsToRemove({
    cwd,
    before: process.env.BEFORE_SHA ?? '',
    after: process.env.AFTER_SHA ?? '',
    base: process.env.BASE_SHA ?? '',
    present: parseLabels(process.env.PR_LABELS),
    gates,
  });
  for (const name of remove) process.stdout.write(`${name}\n`);
  if (printOnly || remove.length === 0) return;
  const repo = process.env.GITHUB_REPOSITORY ?? '';
  const number = process.env.PR_NUMBER ?? '';
  if (!repo || !number)
    fail('invalidate: missing GITHUB_REPOSITORY or PR_NUMBER');
  for (const name of remove) deleteLabel(repo, number, name);
};

const invoked =
  process.argv[1] !== undefined &&
  path.normalize(fileURLToPath(import.meta.url)) ===
    path.normalize(path.resolve(process.argv[1]));

if (invoked) {
  const gates = loadGates();
  if (process.argv[2] === 'invalidate') runInvalidate(gates);
  else runCheck(gates);
}
