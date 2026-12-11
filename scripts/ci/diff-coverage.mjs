#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const fail = (message) => {
  process.stderr.write(`${message}\n`);
  process.exit(1);
};

const argValue = (flag, fallback) => {
  const i = process.argv.indexOf(flag);
  const value = i >= 0 ? process.argv[i + 1] : undefined;
  return value && !value.startsWith('--') ? value : fallback;
};

const argValues = (flag) => {
  const values = [];
  for (let i = 0; i < process.argv.length; i += 1) {
    if (process.argv[i] === flag) {
      const value = process.argv[i + 1];
      if (value && !value.startsWith('--')) values.push(value);
    }
  }
  return values;
};

const unquote = (value) => {
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }
  return value;
};

const escapeRe = (value) => value.replace(/[|\\{}()[\]^$+.*?]/g, '\\$&');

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

/**
 * Restricted YAML for `.github/coverage.yml`.
 */
const parseCoverageConfig = (text) => {
  const exempt = [];
  const baseline = {};
  let threshold = null;
  let mode = null;

  for (const raw of text.split(/\r?\n/)) {
    const trimmed = raw.trim();
    if (trimmed === '' || trimmed.startsWith('#')) continue;
    if (trimmed === 'exempt:') {
      mode = 'exempt';
      continue;
    }
    if (trimmed === 'baseline:') {
      mode = 'baseline';
      continue;
    }
    if (trimmed.startsWith('threshold:')) {
      mode = null;
      const value = unquote(trimmed.slice('threshold:'.length).trim());
      const parsed = Number(value);
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
        throw new Error('coverage.yml: threshold must be 0-100');
      }
      threshold = parsed;
      continue;
    }
    if (mode === 'exempt' && trimmed.startsWith('- ')) {
      const value = unquote(trimmed.slice(2).trim());
      if (!value) throw new Error('coverage.yml: empty exempt glob');
      exempt.push(value);
      continue;
    }
    if (mode === 'baseline' && trimmed.includes(':')) {
      const colon = trimmed.indexOf(':');
      const key = unquote(trimmed.slice(0, colon).trim());
      const value = unquote(trimmed.slice(colon + 1).trim());
      if (!key || !value) throw new Error('coverage.yml: empty baseline field');
      baseline[key] = value;
      continue;
    }
    throw new Error(`coverage.yml: unexpected line: ${trimmed}`);
  }

  if (threshold === null) throw new Error('coverage.yml: missing threshold');
  for (const key of ['workflow', 'artifact', 'path', 'branch']) {
    if (!baseline[key])
      throw new Error(`coverage.yml: missing baseline.${key}`);
  }
  return { threshold, exempt, baseline };
};

const loadConfig = (configPath) => {
  try {
    return parseCoverageConfig(fs.readFileSync(configPath, 'utf8'));
  } catch (error) {
    fail(error instanceof Error ? error.message : 'coverage.yml: invalid');
  }
};

const posix = (file) => file.replace(/\\/g, '/').replace(/^\.\//, '');

const relativize = (file, repoRoot) => {
  const normalized = posix(file);
  const root = posix(repoRoot).replace(/\/$/, '');
  if (normalized.startsWith(`${root}/`))
    return normalized.slice(root.length + 1);
  const src = normalized.lastIndexOf('/src/');
  if (src >= 0) return normalized.slice(src + 1);
  if (normalized.startsWith('src/')) return normalized;
  return normalized;
};

const isSrcPath = (file) => posix(file).startsWith('src/');

const isCommentOrBlank = (line) => {
  const trimmed = line.trim();
  if (trimmed === '') return true;
  if (trimmed.startsWith('//')) return true;
  if (trimmed.startsWith('/*') || trimmed.startsWith('*') || trimmed === '*/') {
    return true;
  }
  return false;
};

const parseUnifiedDiff = (text) => {
  const lines = [];
  let file = null;
  let newLine = 0;
  for (const raw of text.split(/\r?\n/)) {
    if (raw.startsWith('+++ ')) {
      const name = raw.slice(4).trim();
      if (name === '/dev/null') {
        file = null;
        continue;
      }
      file = posix(name.replace(/^b\//, ''));
      continue;
    }
    if (raw.startsWith('@@')) {
      const match = raw.match(/@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
      newLine = match ? Number(match[1]) : 0;
      continue;
    }
    if (file === null) continue;
    if (raw.startsWith('+') && !raw.startsWith('+++')) {
      lines.push({ file, line: newLine, text: raw.slice(1) });
      newLine += 1;
      continue;
    }
    if (raw.startsWith('-') && !raw.startsWith('---')) {
      continue;
    }
    if (raw.startsWith('\\')) continue;
    newLine += 1;
  }
  return lines;
};

const parseLcov = (text, repoRoot) => {
  const hits = new Map();
  let current = null;
  const setHit = (file, line, count) => {
    let fileHits = hits.get(file);
    if (!fileHits) {
      fileHits = new Map();
      hits.set(file, fileHits);
    }
    const prev = fileHits.get(line) ?? 0;
    fileHits.set(line, Math.max(prev, count));
  };
  for (const raw of text.split(/\r?\n/)) {
    if (raw.startsWith('SF:')) {
      current = relativize(raw.slice(3).trim(), repoRoot);
      continue;
    }
    if (raw.startsWith('DA:') && current) {
      const [lineRaw, countRaw] = raw.slice(3).split(',');
      const line = Number(lineRaw);
      const count = Number(countRaw);
      if (Number.isInteger(line) && Number.isFinite(count)) {
        setHit(current, line, count);
      }
      continue;
    }
    if (raw === 'end_of_record') current = null;
  }
  return hits;
};

const parseIstanbul = (raw, repoRoot) => {
  const hits = new Map();
  const setHit = (file, line, count) => {
    let fileHits = hits.get(file);
    if (!fileHits) {
      fileHits = new Map();
      hits.set(file, fileHits);
    }
    const prev = fileHits.get(line) ?? 0;
    fileHits.set(line, Math.max(prev, count));
  };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('coverage JSON is not an object');
  }
  for (const [key, file] of Object.entries(raw)) {
    const rel = relativize(file?.path || key, repoRoot);
    if (file?.l && typeof file.l === 'object') {
      for (const [lineRaw, count] of Object.entries(file.l)) {
        const line = Number(lineRaw);
        if (Number.isInteger(line)) setHit(rel, line, Number(count) || 0);
      }
      continue;
    }
    const map = file?.statementMap;
    const counts = file?.s;
    if (!map || !counts) continue;
    for (const [id, loc] of Object.entries(map)) {
      const line = Number(loc?.start?.line);
      if (!Number.isInteger(line)) continue;
      setHit(rel, line, Number(counts[id]) || 0);
    }
  }
  return hits;
};

const mergeHits = (left, right) => {
  const out = new Map(left);
  for (const [file, lines] of right) {
    let fileHits = out.get(file);
    if (!fileHits) {
      fileHits = new Map();
      out.set(file, fileHits);
    }
    for (const [line, count] of lines) {
      fileHits.set(line, Math.max(fileHits.get(line) ?? 0, count));
    }
  }
  return out;
};

const loadCoverageHits = (files, repoRoot) => {
  let hits = new Map();
  for (const filePath of files) {
    const text = fs.readFileSync(filePath, 'utf8');
    if (
      filePath.endsWith('.info') ||
      text.startsWith('TN:') ||
      text.startsWith('SF:')
    ) {
      hits = mergeHits(hits, parseLcov(text, repoRoot));
      continue;
    }
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      fail(`invalid coverage JSON ${filePath}`);
    }
    hits = mergeHits(hits, parseIstanbul(parsed, repoRoot));
  }
  return hits;
};

const evaluateDiffCoverage = ({
  diffText,
  hits,
  threshold,
  exempt,
  repoRoot,
}) => {
  const added = parseUnifiedDiff(diffText);
  const changed = [];
  for (const row of added) {
    const file = posix(row.file);
    if (!isSrcPath(file)) continue;
    if (exempt.some((glob) => matchGlob(file, glob))) continue;
    if (isCommentOrBlank(row.text)) continue;
    changed.push({ file, line: row.line });
  }
  const uncovered = [];
  let covered = 0;
  for (const row of changed) {
    const count = hits.get(row.file)?.get(row.line);
    if (count === undefined) {
      uncovered.push(row);
      continue;
    }
    if (count > 0) covered += 1;
    else uncovered.push(row);
  }
  const total = changed.length;
  const percent = total === 0 ? 100 : (covered * 100) / total;
  const ok = total === 0 || covered * 100 >= threshold * total;
  return {
    total,
    covered,
    percent,
    ok,
    uncovered,
    threshold,
    repoRoot,
  };
};

const writeSummary = (filePath, result) => {
  if (!filePath) return;
  const percent = result.total === 0 ? 'n/a' : `${result.percent.toFixed(1)}%`;
  const lines = [
    '## Diff coverage',
    '',
    '| changed src lines | covered | coverage | threshold | uncovered lines |',
    '| --- | --- | --- | --- | --- |',
    `| ${result.total} | ${result.covered} | ${percent} | ${result.threshold}% | ${result.uncovered.length} |`,
    '',
  ];
  if (result.uncovered.length > 0) {
    lines.push('Uncovered file:line');
    for (const row of result.uncovered) {
      lines.push(`- ${row.file}:${row.line}`);
    }
    lines.push('');
  }
  fs.appendFileSync(filePath, `${lines.join('\n')}\n`);
};

const gitDiff = (repoRoot, base) => {
  const mb = spawnSync('git', ['merge-base', base, 'HEAD'], {
    cwd: repoRoot,
    encoding: 'utf8',
  });
  if (mb.status !== 0) {
    fail(`git merge-base failed: ${(mb.stderr || mb.stdout).trim()}`);
  }
  const mergeBase = mb.stdout.trim();
  const diff = spawnSync('git', ['diff', '-U0', mergeBase, 'HEAD'], {
    cwd: repoRoot,
    encoding: 'utf8',
    maxBuffer: 20_000_000,
  });
  if (diff.status !== 0) {
    fail(`git diff failed: ${(diff.stderr || diff.stdout).trim()}`);
  }
  return diff.stdout;
};

const runCli = () => {
  const repoRoot = path.resolve(
    argValue(
      '--repo',
      path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'),
    ),
  );
  const config = loadConfig(
    path.resolve(
      argValue('--config', path.join(repoRoot, '.github/coverage.yml')),
    ),
  );
  const diffPath = argValue('--diff', '');
  const base = argValue('--base', '');
  const diffText = diffPath
    ? fs.readFileSync(diffPath, 'utf8')
    : gitDiff(repoRoot, base || 'origin/develop');
  const coverageFiles = argValues('--coverage');
  const hits =
    coverageFiles.length > 0
      ? loadCoverageHits(coverageFiles, repoRoot)
      : new Map();
  const result = evaluateDiffCoverage({
    diffText,
    hits,
    threshold: config.threshold,
    exempt: config.exempt,
    repoRoot,
  });
  if (result.total > 0 && coverageFiles.length === 0) {
    fail(
      'no coverage file: run Vitest with V8 coverage (json or lcov) and pass --coverage',
    );
  }
  const summary =
    argValue('--summary', '') || process.env.GITHUB_STEP_SUMMARY || '';
  writeSummary(summary, result);
  if (!result.ok) {
    process.stderr.write(
      `diff coverage ${result.percent.toFixed(1)}% < ${result.threshold}% (${result.covered}/${result.total})\n`,
    );
    for (const row of result.uncovered) {
      process.stderr.write(`${row.file}:${row.line}\n`);
    }
    process.exit(1);
  }
  const percent = result.total === 0 ? 'n/a' : `${result.percent.toFixed(1)}%`;
  process.stdout.write(
    `ok changed=${result.total} covered=${result.covered} coverage=${percent}\n`,
  );
};

const invoked =
  process.argv[1] !== undefined &&
  path.normalize(fileURLToPath(import.meta.url)) ===
    path.normalize(path.resolve(process.argv[1]));

if (invoked) {
  runCli();
}

export {
  evaluateDiffCoverage,
  loadConfig,
  parseCoverageConfig,
  parseIstanbul,
  parseLcov,
  parseUnifiedDiff,
  writeSummary,
};
