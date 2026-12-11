// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..',
);
const script = path.join(repoRoot, 'scripts/ci/acceptance-regression.mjs');
const configPath = path.join(repoRoot, '.github/coverage.yml');

interface CliResult {
  readonly status: number;
  readonly stdout: string;
  readonly stderr: string;
}

const spec = (
  title: string,
  status: 'passed' | 'failed' | 'skipped',
  extra: {
    readonly file?: string;
    readonly annotations?: readonly { type: string; description?: string }[];
  } = {},
): Record<string, unknown> => ({
  title,
  file: extra.file ?? 'tests/acceptance/specs/a.spec.ts',
  ok: status === 'passed',
  tests: [
    {
      expectedStatus: status === 'skipped' ? 'skipped' : 'passed',
      status:
        status === 'passed'
          ? 'expected'
          : status === 'skipped'
            ? 'skipped'
            : 'unexpected',
      annotations: extra.annotations ?? [],
      results: [{ status }],
    },
  ],
});

const report = (
  specs: readonly Record<string, unknown>[],
): Record<string, unknown> => ({
  suites: [
    {
      title: '',
      file: 'tests/acceptance/specs/a.spec.ts',
      specs,
      suites: [],
    },
  ],
});

const runCli = (
  baseline: unknown,
  head: unknown,
  extra: readonly string[] = [],
): CliResult => {
  const dir = mkdtempSync(path.join(tmpdir(), 'acceptance-reg-'));
  const baselinePath = path.join(dir, 'baseline.json');
  const headPath = path.join(dir, 'head.json');
  writeFileSync(baselinePath, `${JSON.stringify(baseline)}\n`);
  writeFileSync(headPath, `${JSON.stringify(head)}\n`);
  const result = spawnSync(
    process.execPath,
    [
      script,
      '--config',
      configPath,
      '--baseline',
      baselinePath,
      '--head',
      headPath,
      '--signed-in-scope',
      '0',
      ...extra,
    ],
    {
      encoding: 'utf8',
      env: process.env,
      timeout: 30_000,
      maxBuffer: 2_000_000,
    },
  );
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
};

describe('acceptance-regression', () => {
  it('[AC:I300-1] passes when nothing changed', () => {
    const body = report([spec('[AC:I242-1] listing page loads', 'passed')]);
    const result = runCli(body, body);
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('regressed=0');
  });

  it('[AC:I300-1] fails when a passed [AC:ID] test fails', () => {
    const result = runCli(
      report([spec('[AC:I242-1] listing page loads', 'passed')]),
      report([spec('[AC:I242-1] listing page loads', 'failed')]),
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      'regression [AC:I242-1] listing page loads: passed -> failed',
    );
  });

  it('[AC:I300-1] fails when a passed [AC:ID] test is missing', () => {
    const result = runCli(
      report([
        spec('[AC:I242-1] listing page loads', 'passed'),
        spec('[AC:I242-2] healthz is 200', 'passed'),
      ]),
      report([spec('[AC:I242-2] healthz is 200', 'passed')]),
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('[AC:I242-1]');
    expect(result.stderr).toContain('passed -> missing');
  });

  it('[AC:I300-1] passes when a newly added test is passing', () => {
    const result = runCli(
      report([spec('[AC:I242-1] listing page loads', 'passed')]),
      report([
        spec('[AC:I242-1] listing page loads', 'passed'),
        spec('[AC:I242-99] brand new check', 'passed'),
      ]),
    );
    expect(result.status).toBe(0);
  });

  it('fails when a passed test is newly skipped', () => {
    const result = runCli(
      report([spec('[AC:I242-1] listing page loads', 'passed')]),
      report([spec('[AC:I242-1] listing page loads', 'skipped')]),
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('passed -> skipped');
  });

  it('passes when a baseline failure still fails', () => {
    const result = runCli(
      report([spec('[AC:I242-1] listing page loads', 'failed')]),
      report([spec('[AC:I242-1] listing page loads', 'failed')]),
    );
    expect(result.status).toBe(0);
  });

  it('passes when a new test fails and was not in the baseline as passed', () => {
    const result = runCli(
      report([spec('[AC:I242-1] listing page loads', 'passed')]),
      report([
        spec('[AC:I242-1] listing page loads', 'passed'),
        spec('[AC:I242-99] brand new check', 'failed'),
      ]),
    );
    expect(result.status).toBe(0);
  });

  it('ignores numbered quarantine-marker titles', () => {
    const result = runCli(
      report([
        spec('[quarantine #12] [AC:I242-1] listing page loads', 'passed'),
      ]),
      report([
        spec('[quarantine #12] [AC:I242-1] listing page loads', 'failed'),
      ]),
    );
    expect(result.status).toBe(0);
  });

  it('ignores signed-in tests on pull requests', () => {
    const annotations = [
      { type: 'skip', description: 'blocked: set PRIVY_TEST_TALENT_EMAIL' },
    ];
    const result = runCli(
      report([spec('[AC:I242-8] talent can apply', 'passed', { annotations })]),
      report([
        spec('[AC:I242-8] talent can apply', 'skipped', { annotations }),
      ]),
    );
    expect(result.status).toBe(0);
  });

  it('fails a signed-in test that passed on develop and now skips', () => {
    const annotations = [
      { type: 'skip', description: 'blocked: set PRIVY_TEST_TALENT_EMAIL' },
    ];
    const dir = mkdtempSync(path.join(tmpdir(), 'acceptance-dev-'));
    const baselinePath = path.join(dir, 'baseline.json');
    const headPath = path.join(dir, 'head.json');
    writeFileSync(
      baselinePath,
      `${JSON.stringify(report([spec('[AC:I242-8] talent can apply', 'passed')]))}\n`,
    );
    writeFileSync(
      headPath,
      `${JSON.stringify(report([spec('[AC:I242-8] talent can apply', 'skipped', { annotations })]))}\n`,
    );
    const result = spawnSync(
      process.execPath,
      [
        script,
        '--config',
        configPath,
        '--baseline',
        baselinePath,
        '--head',
        headPath,
        '--signed-in-scope',
        '1',
      ],
      {
        encoding: 'utf8',
        env: process.env,
        timeout: 30_000,
        maxBuffer: 2_000_000,
      },
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('talent can apply');
    expect(result.stderr).toContain('passed -> skipped');
  });

  it('matches tests without [AC:ID] by file plus full title', () => {
    const result = runCli(
      report([spec('plain title without id', 'passed')]),
      report([spec('plain title without id', 'failed')]),
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('plain title without id');
  });

  it('[AC:I300-2] fails closed when the baseline file is missing', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'acceptance-missing-'));
    const headPath = path.join(dir, 'head.json');
    writeFileSync(
      headPath,
      `${JSON.stringify(report([spec('[AC:I242-1] listing page loads', 'passed')]))}\n`,
    );
    const result = spawnSync(
      process.execPath,
      [
        script,
        '--config',
        configPath,
        '--baseline',
        path.join(dir, 'missing.json'),
        '--head',
        headPath,
        '--signed-in-scope',
        '0',
      ],
      {
        encoding: 'utf8',
        env: process.env,
        timeout: 30_000,
        maxBuffer: 2_000_000,
      },
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('no green develop acceptance report');
    expect(result.stderr).toContain('gh run list --workflow=acceptance.yml');
    expect(result.stderr).toContain('acceptance-report');
    expect(result.stderr).toContain('test-results/report.json');
  });

  it('[AC:I300-6] writes compared and regressed counts to the step summary', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'acceptance-sum-'));
    const summary = path.join(dir, 'summary.md');
    const result = runCli(
      report([spec('[AC:I242-1] listing page loads', 'passed')]),
      report([spec('[AC:I242-1] listing page loads', 'failed')]),
      ['--summary', summary],
    );
    expect(result.status).toBe(1);
    const body = readFileSync(summary, 'utf8');
    expect(body).toContain('| compared | regressed |');
    expect(body).toContain('| 1 | 1 |');
    expect(body).toContain('[AC:I242-1]');
  });
});
