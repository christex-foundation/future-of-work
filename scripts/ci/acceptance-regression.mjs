#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AC_RE = /\[AC:([A-Za-z0-9][A-Za-z0-9._-]*)\]/g;
const QUARANTINE_RE = /\[quarantine #\d+\]/;
const BLOCKED_PREFIX = 'blocked:';

const fail = (message) => {
  process.stderr.write(`${message}\n`);
  process.exit(1);
};

const argValue = (flag, fallback) => {
  const i = process.argv.indexOf(flag);
  const value = i >= 0 ? process.argv[i + 1] : undefined;
  return value && !value.startsWith('--') ? value : fallback;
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

const extractAcIds = (title) => {
  const ids = [];
  AC_RE.lastIndex = 0;
  let match = AC_RE.exec(title);
  while (match) {
    ids.push(match[1] ?? '');
    match = AC_RE.exec(title);
  }
  return ids.filter(Boolean);
};

const isQuarantined = (title) => QUARANTINE_RE.test(title);

const isSignedIn = (annotations) =>
  (annotations ?? []).some((item) => {
    if (!item || typeof item !== 'object') return false;
    const description = String(item.description ?? '');
    return description.startsWith(BLOCKED_PREFIX);
  });

const outcomeOf = (test) => {
  if (test.status === 'skipped' || test.expectedStatus === 'skipped') {
    return 'skipped';
  }
  const last = Array.isArray(test.results)
    ? test.results[test.results.length - 1]
    : undefined;
  const status = last?.status ?? test.status;
  if (status === 'passed' || status === 'expected') return 'passed';
  if (status === 'skipped') return 'skipped';
  return 'failed';
};

const parseSpec = (spec, parentTitles, fileHint) => {
  const title = String(spec.title ?? '');
  const file = String(spec.file || fileHint || '');
  const tests = Array.isArray(spec.tests) ? spec.tests : [];
  const first = tests[0] ?? {};
  const fullTitle = [...parentTitles, title].filter(Boolean).join(' ');
  const acIds = extractAcIds(fullTitle);
  const id =
    acIds.length > 0
      ? `ac:${[...acIds].sort().join(',')}`
      : `title:${file}\0${fullTitle}`;
  return {
    id,
    acIds,
    title: fullTitle,
    file,
    status: outcomeOf(first),
    quarantined: isQuarantined(fullTitle),
    signedIn: isSignedIn(first.annotations),
  };
};

const walkSuite = (suite, parentTitles, fileHint, out) => {
  const title = String(suite.title ?? '');
  const titles = title ? [...parentTitles, title] : parentTitles;
  const file = String(suite.file || fileHint || '');
  for (const spec of suite.specs ?? []) {
    out.push(parseSpec(spec, titles, spec.file || file));
  }
  for (const child of suite.suites ?? []) {
    walkSuite(child, titles, file, out);
  }
};

const parsePlaywrightReport = (raw) => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('acceptance report is not an object');
  }
  const out = [];
  for (const suite of raw.suites ?? []) {
    walkSuite(suite, [], '', out);
  }
  return out;
};

const missingBaselineMessage = (baseline) =>
  [
    'no green develop acceptance report',
    `Bootstrap: run the Acceptance workflow (${baseline.workflow}) on ${baseline.branch} until it succeeds, then keep artifact ${baseline.artifact} at ${baseline.path}.`,
    `Query: gh run list --workflow=${baseline.workflow} --branch=${baseline.branch} --status=success`,
    'The gate fails closed until that artifact exists and can be downloaded with actions:read.',
  ].join('\n');

const missingHeadMessage = (baseline) =>
  [
    'no acceptance report for this head',
    `The Acceptance workflow (${baseline.workflow}) must upload artifact ${baseline.artifact} at ${baseline.path}.`,
  ].join('\n');

const compareAcceptance = (baselineTests, headTests, options) => {
  const signedInInScope = options.signedInInScope === true;
  const headById = new Map();
  for (const test of headTests) {
    if (!headById.has(test.id)) headById.set(test.id, []);
    headById.get(test.id).push(test);
  }

  const compared = [];
  const regressions = [];

  for (const test of baselineTests) {
    if (test.quarantined) continue;
    if (test.signedIn && !signedInInScope) continue;
    if (test.status !== 'passed') continue;
    compared.push(test);
    const matches = headById.get(test.id) ?? [];
    const live = matches.filter((row) => {
      if (row.quarantined) return false;
      if (!signedInInScope && row.signedIn) return false;
      return true;
    });
    if (live.length === 0) {
      if (!signedInInScope && matches.some((row) => row.signedIn)) continue;
      regressions.push({
        id: test.id,
        acIds: test.acIds,
        title: test.title,
        from: 'passed',
        to: 'missing',
      });
      continue;
    }
    const worst = live.some((row) => row.status === 'failed')
      ? 'failed'
      : live.every((row) => row.status === 'skipped')
        ? 'skipped'
        : live.every((row) => row.status === 'passed')
          ? 'passed'
          : 'failed';
    if (worst === 'passed') continue;
    regressions.push({
      id: test.id,
      acIds: test.acIds,
      title: test.title,
      from: 'passed',
      to: worst,
    });
  }

  return { compared, regressions };
};

const formatRegression = (row) =>
  `regression ${row.title}: ${row.from} -> ${row.to}`;

const writeSummary = (filePath, compared, regressions) => {
  if (!filePath) return;
  const lines = [
    '## Acceptance regression',
    '',
    '| compared | regressed |',
    '| --- | --- |',
    `| ${compared.length} | ${regressions.length} |`,
    '',
  ];
  if (regressions.length > 0) {
    lines.push('Regressed IDs:');
    for (const row of regressions) {
      const id =
        row.acIds.length > 0
          ? row.acIds.map((ac) => `[AC:${ac}]`).join(' ')
          : row.title;
      lines.push(`- ${id} ${row.title}: ${row.from} -> ${row.to}`);
    }
    lines.push('');
  }
  fs.appendFileSync(filePath, `${lines.join('\n')}\n`);
};

const readJson = (filePath) => {
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return { ok: false };
  }
  return { ok: true, value: parsed };
};

const ghJson = (args) => {
  const result = spawnSync('gh', args, {
    encoding: 'utf8',
    env: process.env,
    maxBuffer: 10_000_000,
  });
  if (result.status !== 0) {
    return { ok: false, stderr: (result.stderr || result.stdout).trim() };
  }
  try {
    return { ok: true, value: JSON.parse(result.stdout) };
  } catch {
    return { ok: false, stderr: 'invalid gh JSON' };
  }
};

const findReport = (root, relPath) => {
  const direct = path.join(root, relPath);
  if (fs.existsSync(direct)) return direct;
  const nested = path.join(root, path.basename(relPath));
  if (fs.existsSync(nested)) return nested;
  const matches = [];
  const walk = (dir, depth) => {
    if (depth > 4) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full, depth + 1);
      else if (entry.name === path.basename(relPath)) matches.push(full);
    }
  };
  walk(root, 0);
  return matches[0];
};

const downloadArtifact = ({ runId, artifact, dest }) => {
  fs.mkdirSync(dest, { recursive: true });
  const result = spawnSync(
    'gh',
    ['run', 'download', String(runId), '--name', artifact, '--dir', dest],
    { encoding: 'utf8', env: process.env },
  );
  if (result.status !== 0) {
    return { ok: false, stderr: (result.stderr || result.stdout).trim() };
  }
  return { ok: true };
};

const fetchBaselineReport = (baseline) => {
  const listed = ghJson([
    'run',
    'list',
    '--workflow',
    baseline.workflow,
    '--branch',
    baseline.branch,
    '--status',
    'success',
    '--limit',
    '20',
    '--json',
    'databaseId,headSha,conclusion,status',
  ]);
  if (!listed.ok || !Array.isArray(listed.value) || listed.value.length === 0) {
    return { ok: false };
  }
  const dest = path.join(
    process.env.RUNNER_TEMP || '/tmp',
    'acceptance-baseline',
  );
  for (const run of listed.value) {
    const id = run.databaseId;
    if (!id) continue;
    const downloaded = downloadArtifact({
      runId: id,
      artifact: baseline.artifact,
      dest,
    });
    if (!downloaded.ok) continue;
    const filePath = findReport(dest, baseline.path);
    if (filePath) return { ok: true, path: filePath };
  }
  return { ok: false };
};

const fetchHeadReport = (baseline, sha) => {
  if (!sha) return { ok: false };
  const listed = ghJson([
    'run',
    'list',
    '--workflow',
    baseline.workflow,
    '--commit',
    sha,
    '--limit',
    '20',
    '--json',
    'databaseId,status,conclusion,headSha',
  ]);
  if (!listed.ok || !Array.isArray(listed.value)) return { ok: false };
  const dest = path.join(process.env.RUNNER_TEMP || '/tmp', 'acceptance-head');
  const deadline = Date.now() + 50 * 60 * 1000;
  const runs = listed.value.filter(
    (run) => run.headSha === sha || !run.headSha,
  );
  if (runs.length === 0) return { ok: false };
  while (Date.now() < deadline) {
    for (const run of runs) {
      if (run.status && run.status !== 'completed') continue;
      const downloaded = downloadArtifact({
        runId: run.databaseId,
        artifact: baseline.artifact,
        dest,
      });
      if (!downloaded.ok) continue;
      const filePath = findReport(dest, baseline.path);
      if (filePath) return { ok: true, path: filePath };
    }
    const stillRunning = runs.some(
      (run) => run.status && run.status !== 'completed',
    );
    if (!stillRunning) break;
    spawnSync('sleep', ['30'], { encoding: 'utf8' });
    const refreshed = ghJson([
      'run',
      'list',
      '--workflow',
      baseline.workflow,
      '--commit',
      sha,
      '--limit',
      '20',
      '--json',
      'databaseId,status,conclusion,headSha',
    ]);
    if (refreshed.ok && Array.isArray(refreshed.value)) {
      runs.splice(0, runs.length, ...refreshed.value);
    }
  }
  return { ok: false };
};

const signedInInScopeFromEnv = () => {
  const eventName = process.env.EVENT_NAME ?? '';
  const ref = process.env.REF ?? '';
  return eventName !== 'pull_request' && ref === 'refs/heads/develop';
};

const runCli = () => {
  const repoRoot = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../..',
  );
  const config = loadConfig(
    path.resolve(
      argValue('--config', path.join(repoRoot, '.github/coverage.yml')),
    ),
  );
  let baselinePath = argValue('--baseline', '');
  let headPath = argValue('--head', '');
  if (!baselinePath) {
    const fetched = fetchBaselineReport(config.baseline);
    if (!fetched.ok) fail(missingBaselineMessage(config.baseline));
    baselinePath = fetched.path;
  }
  if (!fs.existsSync(baselinePath)) {
    fail(missingBaselineMessage(config.baseline));
  }
  if (!headPath) {
    const fetched = fetchHeadReport(
      config.baseline,
      process.env.HEAD_SHA || process.env.GITHUB_SHA || '',
    );
    if (!fetched.ok) fail(missingHeadMessage(config.baseline));
    headPath = fetched.path;
  }
  if (!fs.existsSync(headPath)) {
    fail(missingHeadMessage(config.baseline));
  }
  const baselineJson = readJson(baselinePath);
  const headJson = readJson(headPath);
  if (!baselineJson.ok) fail(missingBaselineMessage(config.baseline));
  if (!headJson.ok) fail(missingHeadMessage(config.baseline));
  let baselineTests;
  let headTests;
  try {
    baselineTests = parsePlaywrightReport(baselineJson.value);
    headTests = parsePlaywrightReport(headJson.value);
  } catch (error) {
    fail(error instanceof Error ? error.message : 'acceptance report: invalid');
  }
  const explicit = argValue('--signed-in-scope', '');
  const scope =
    explicit === '1'
      ? true
      : explicit === '0'
        ? false
        : signedInInScopeFromEnv();
  const result = compareAcceptance(baselineTests, headTests, {
    signedInInScope: scope,
  });
  const summary =
    argValue('--summary', '') || process.env.GITHUB_STEP_SUMMARY || '';
  writeSummary(summary, result.compared, result.regressions);
  if (result.regressions.length > 0) {
    for (const row of result.regressions) {
      process.stderr.write(`${formatRegression(row)}\n`);
    }
    process.exit(1);
  }
  process.stdout.write(`ok compared=${result.compared.length} regressed=0\n`);
};

const invoked =
  process.argv[1] !== undefined &&
  path.normalize(fileURLToPath(import.meta.url)) ===
    path.normalize(path.resolve(process.argv[1]));

if (invoked) {
  runCli();
}

export {
  compareAcceptance,
  formatRegression,
  loadConfig,
  missingBaselineMessage,
  missingHeadMessage,
  parseCoverageConfig,
  parsePlaywrightReport,
  writeSummary,
};
