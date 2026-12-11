#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Exit Bar H6. Median wall clock of the last 10 completed `ci` runs on develop.
// node scripts/ci/report-ci-time.mjs [--runs-json path] [--jobs-json path] [--max-median-ms 600000] [--report-only]
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';

const CAP_MS = 10 * 60 * 1000;
const LIMIT = 10;

const arg = (flag, fallback) => {
  const i = process.argv.indexOf(flag);
  const value = i > 0 ? process.argv[i + 1] : undefined;
  return value && !value.startsWith('--') ? value : fallback;
};

const maxMedianMs = Number(arg('--max-median-ms', String(CAP_MS)));
const runsJson = arg('--runs-json', '');
const jobsJson = arg('--jobs-json', '');
const reportOnly = process.argv.includes('--report-only');

const fail = (message) => {
  process.stderr.write(`${message}\n`);
  process.exit(1);
};

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

const ghJson = (args) => {
  const result = spawnSync('gh', args, {
    encoding: 'utf8',
    env: process.env,
  });
  if (result.status !== 0) {
    fail(`gh ${args.join(' ')}: ${(result.stderr || result.stdout).trim()}`);
  }
  return JSON.parse(result.stdout);
};

const durationMs = (start, end) => {
  const from = Date.parse(start);
  const to = Date.parse(end);
  if (!Number.isFinite(from) || !Number.isFinite(to) || to < from) return 0;
  return to - from;
};

const fmt = (ms) => {
  const total = Math.round(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}m ${s}s`;
};

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const a = sorted[mid];
  const b = sorted[mid - 1];
  if (sorted.length % 2 === 0 && b !== undefined && a !== undefined) {
    return (a + b) / 2;
  }
  return a ?? 0;
};

const rawRuns = runsJson
  ? readJson(runsJson)
  : ghJson([
      'run',
      'list',
      '--workflow',
      'ci.yml',
      '--branch',
      'develop',
      '--limit',
      '30',
      '--json',
      'databaseId,conclusion,status,startedAt,updatedAt',
    ]);

if (!Array.isArray(rawRuns)) fail('runs must be a JSON array');

const runs = [];
for (const run of rawRuns) {
  if (!run || typeof run !== 'object') continue;
  if (run.status && run.status !== 'completed') continue;
  if (run.conclusion === 'cancelled') continue;
  const ms = durationMs(run.startedAt, run.updatedAt);
  runs.push({
    id: run.databaseId,
    conclusion: String(run.conclusion ?? ''),
    ms,
  });
  if (runs.length >= LIMIT) break;
}

if (runs.length === 0) fail('no completed ci runs on develop');

const med = median(runs.map((run) => run.ms));
const lines = [
  `median ${fmt(med)} (${Math.round(med)}ms) cap ${fmt(maxMedianMs)} n=${runs.length}`,
  ...runs.map((run) => `run ${run.id} ${run.conclusion} ${fmt(run.ms)}`),
];

const newest = runs[0];
let jobsPayload = jobsJson ? readJson(jobsJson) : null;
if (!jobsPayload && newest && !runsJson) {
  jobsPayload = ghJson(['run', 'view', String(newest.id), '--json', 'jobs']);
}
if (jobsPayload && newest) {
  lines.push(`jobs for run ${newest.id}`);
  const jobs = Array.isArray(jobsPayload.jobs) ? jobsPayload.jobs : [];
  for (const job of jobs) {
    const jobMs = durationMs(job.startedAt, job.completedAt);
    lines.push(`  ${job.name} ${fmt(jobMs)} ${job.conclusion ?? ''}`);
    for (const step of job.steps ?? []) {
      if (!step.startedAt || !step.completedAt) continue;
      lines.push(
        `    ${step.name} ${fmt(durationMs(step.startedAt, step.completedAt))}`,
      );
    }
  }
}

const text = `${lines.join('\n')}\n`;
process.stdout.write(text);
const summary = process.env.GITHUB_STEP_SUMMARY;
if (summary)
  fs.appendFileSync(summary, `## CI duration\n\n\`\`\`\n${text}\`\`\`\n`);

if (med > maxMedianMs) {
  const over = `median ${fmt(med)} exceeds ${fmt(maxMedianMs)}`;
  if (reportOnly) {
    process.stderr.write(`::warning::${over}\n`);
  } else {
    fail(over);
  }
}
