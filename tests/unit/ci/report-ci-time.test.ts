// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..',
);
const script = path.join(repoRoot, 'scripts/ci/report-ci-time.mjs');

interface CliResult {
  readonly status: number;
  readonly stdout: string;
  readonly stderr: string;
}

const temps: string[] = [];

afterEach(() => {
  for (const dir of temps.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

const iso = (minute: number): string =>
  `2026-01-01T00:${String(minute).padStart(2, '0')}:00Z`;

const writeRuns = (
  durationsMin: readonly number[],
): { readonly runs: string; readonly jobs: string } => {
  const dir = mkdtempSync(path.join(tmpdir(), 'ci-time-'));
  temps.push(dir);
  const runs = durationsMin.map((minutes, index) => ({
    databaseId: 100 + index,
    conclusion: 'success',
    status: 'completed',
    startedAt: iso(0),
    updatedAt: iso(minutes),
  }));
  const runsPath = path.join(dir, 'runs.json');
  const jobsPath = path.join(dir, 'jobs.json');
  writeFileSync(runsPath, `${JSON.stringify(runs)}\n`);
  writeFileSync(
    jobsPath,
    `${JSON.stringify({
      jobs: [
        {
          name: 'check',
          conclusion: 'success',
          startedAt: iso(0),
          completedAt: iso(4),
          steps: [
            {
              name: 'Lint',
              startedAt: iso(0),
              completedAt: iso(1),
            },
          ],
        },
      ],
    })}\n`,
  );
  return { runs: runsPath, jobs: jobsPath };
};

const runCli = (
  runsPath: string,
  jobsPath: string,
  maxMedianMs: string,
  extraArgs: readonly string[] = [],
  env: Readonly<Record<string, string>> = {},
): CliResult => {
  const result = spawnSync(
    process.execPath,
    [
      script,
      '--runs-json',
      runsPath,
      '--jobs-json',
      jobsPath,
      '--max-median-ms',
      maxMedianMs,
      ...extraArgs,
    ],
    { encoding: 'utf8', env: { ...process.env, ...env } },
  );
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
};

describe('report-ci-time', () => {
  it('passes when the median is at the cap', () => {
    const files = writeRuns([4, 5, 6, 5, 5, 5, 5, 5, 5, 5]);
    const result = runCli(files.runs, files.jobs, String(10 * 60 * 1000));

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('median 5m 0s');
    expect(result.stdout).toContain('jobs for run 100');
    expect(result.stdout).toContain('check 4m 0s');
    expect(result.stdout).toContain('Lint 1m 0s');
  });

  it('fails when the median is over the cap', () => {
    const files = writeRuns([11, 12, 13, 11, 11, 11, 11, 11, 11, 11]);
    const result = runCli(files.runs, files.jobs, String(10 * 60 * 1000));

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('exceeds 10m 0s');
    expect(result.stderr).not.toContain('::warning::');
    expect(result.stdout).toContain('median 11m 0s');
  });

  it('report-only warns and exits 0 when the median is over the cap', () => {
    const files = writeRuns([11, 12, 13, 11, 11, 11, 11, 11, 11, 11]);
    const dir = mkdtempSync(path.join(tmpdir(), 'ci-time-summary-'));
    temps.push(dir);
    const summaryPath = path.join(dir, 'summary.md');
    writeFileSync(summaryPath, '');
    const result = runCli(
      files.runs,
      files.jobs,
      String(10 * 60 * 1000),
      ['--report-only'],
      { GITHUB_STEP_SUMMARY: summaryPath },
    );

    expect(result.status, result.stderr).toBe(0);
    expect(result.stderr).toContain('::warning::median 11m 0s exceeds 10m 0s');
    expect(result.stdout).toContain('median 11m 0s');
    expect(result.stdout).toContain('cap 10m 0s');
    const summary = readFileSync(summaryPath, 'utf8');
    expect(summary).toContain('## CI duration');
    expect(summary).toContain('median 11m 0s');
    expect(summary).toContain('cap 10m 0s');
  });

  it('report-only stays quiet and exits 0 when the median is at the cap', () => {
    const files = writeRuns([4, 5, 6, 5, 5, 5, 5, 5, 5, 5]);
    const result = runCli(files.runs, files.jobs, String(10 * 60 * 1000), [
      '--report-only',
    ]);

    expect(result.status, result.stderr).toBe(0);
    expect(result.stderr).not.toContain('::warning::');
    expect(result.stdout).toContain('median 5m 0s');
  });
});

describe('ci.yml CI duration step', () => {
  const ciYml = readFileSync(
    path.join(repoRoot, '.github/workflows/ci.yml'),
    'utf8',
  );
  const checkStart = ciYml.indexOf('\n  check:\n');
  const auditStart = ciYml.indexOf('\n  audit:\n');
  const checkBlock = ciYml.slice(checkStart, auditStart);

  it('runs after Postgres tests, always, report-only on pull_request', () => {
    const postgres = checkBlock.indexOf('\n      - name: Postgres tests\n');
    const duration = checkBlock.indexOf('\n      - name: CI duration\n');
    expect(postgres).toBeGreaterThan(-1);
    expect(duration).toBeGreaterThan(postgres);
    expect(checkBlock.slice(duration)).toContain('if: always()');
    expect(checkBlock.slice(duration)).toContain('--report-only');
    expect(checkBlock.slice(duration)).toContain(
      'if [ "$EVENT_NAME" = "pull_request" ]; then',
    );
  });
});
