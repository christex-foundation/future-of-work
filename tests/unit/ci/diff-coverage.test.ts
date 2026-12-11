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
const script = path.join(repoRoot, 'scripts/ci/diff-coverage.mjs');
const repoConfig = path.join(repoRoot, '.github/coverage.yml');

interface CliResult {
  readonly status: number;
  readonly stdout: string;
  readonly stderr: string;
}

const hunk = (file: string, start: number, body: readonly string[]): string => {
  const lines = [
    `diff --git a/${file} b/${file}`,
    `--- a/${file}`,
    `+++ b/${file}`,
    `@@ -0,0 +${start},${body.length} @@`,
    ...body.map((line) => `+${line}`),
  ];
  return `${lines.join('\n')}\n`;
};

const istanbul = (
  file: string,
  lines: Readonly<Record<number, number>>,
): Record<string, unknown> => {
  const statementMap: Record<string, unknown> = {};
  const s: Record<string, number> = {};
  Object.entries(lines).forEach(([line, count], index) => {
    statementMap[String(index)] = {
      start: { line: Number(line), column: 0 },
      end: { line: Number(line), column: 10 },
    };
    s[String(index)] = count;
  });
  return {
    [file]: {
      path: file,
      statementMap,
      s,
    },
  };
};

const runCli = (
  diffText: string,
  coverage: unknown | undefined,
  extra: readonly string[] = [],
  configPath: string = repoConfig,
): CliResult => {
  const dir = mkdtempSync(path.join(tmpdir(), 'diff-cov-'));
  const diffPath = path.join(dir, 'pr.diff');
  writeFileSync(diffPath, diffText);
  const args = [
    script,
    '--config',
    configPath,
    '--diff',
    diffPath,
    '--repo',
    repoRoot,
    ...extra,
  ];
  if (coverage !== undefined) {
    const coveragePath = path.join(dir, 'coverage-final.json');
    writeFileSync(coveragePath, `${JSON.stringify(coverage)}\n`);
    args.push('--coverage', coveragePath);
  }
  const result = spawnSync(process.execPath, args, {
    encoding: 'utf8',
    env: process.env,
    timeout: 30_000,
    maxBuffer: 2_000_000,
  });
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
};

describe('diff-coverage', () => {
  it('[AC:I300-3] fails at 79% of changed executable src lines', () => {
    const body = Array.from(
      { length: 100 },
      (_, i) => `export const n${i} = ${i};`,
    );
    const lineHits: Record<number, number> = {};
    for (let i = 1; i <= 100; i += 1) lineHits[i] = i <= 79 ? 1 : 0;
    const result = runCli(
      hunk('src/lib/n.ts', 1, body),
      istanbul('src/lib/n.ts', lineHits),
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('79.0% < 80%');
    expect(result.stderr).toContain('src/lib/n.ts:80');
  });

  it('[AC:I300-3] passes at 80% of changed executable src lines', () => {
    const body = Array.from(
      { length: 10 },
      (_, i) => `export const n${i} = ${i};`,
    );
    const lineHits: Record<number, number> = {};
    for (let i = 1; i <= 10; i += 1) lineHits[i] = i <= 8 ? 1 : 0;
    const result = runCli(
      hunk('src/lib/n.ts', 1, body),
      istanbul('src/lib/n.ts', lineHits),
    );
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('coverage=80.0%');
  });

  it('fails at 79.9% of changed executable src lines', () => {
    const body = Array.from(
      { length: 1000 },
      (_, i) => `export const n${i} = ${i};`,
    );
    const lineHits: Record<number, number> = {};
    for (let i = 1; i <= 1000; i += 1) lineHits[i] = i <= 799 ? 1 : 0;
    const result = runCli(
      hunk('src/lib/n.ts', 1, body),
      istanbul('src/lib/n.ts', lineHits),
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('79.9% < 80%');
  });

  it('[AC:I300-3] passes when there are zero changed src lines', () => {
    const result = runCli(
      hunk('docs/architecture/deployment.md', 1, [
        'GitHub Actions runs the aggregate ci job.',
      ]),
      undefined,
    );
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('changed=0');
  });

  it('honours exempt globs only from the config', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'diff-exempt-'));
    const configPath = path.join(dir, 'coverage.yml');
    writeFileSync(
      configPath,
      [
        'threshold: 80',
        'exempt:',
        '  - src/generated/**',
        '  - src/**/*.d.ts',
        'baseline:',
        '  workflow: acceptance.yml',
        '  artifact: acceptance-report',
        '  path: test-results/report.json',
        '  branch: develop',
        '',
      ].join('\n'),
    );
    const diffText = [
      hunk('src/generated/prisma/client.ts', 1, ['export const x = 1;']),
      hunk('src/lib/n.ts', 1, ['export const y = 1;']),
    ].join('');
    const result = runCli(
      diffText,
      istanbul('src/lib/n.ts', { 1: 1 }),
      [],
      configPath,
    );
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('changed=1');
  });

  it('does not honour an inline istanbul ignore', () => {
    const result = runCli(
      hunk('src/lib/n.ts', 1, [
        '/* istanbul ignore next */',
        'export const y = 1;',
      ]),
      istanbul('src/lib/n.ts', { 2: 0 }),
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('src/lib/n.ts:2');
  });

  it('[AC:I300-5] reads the threshold from the config file', () => {
    const parsed = readFileSync(repoConfig, 'utf8');
    expect(parsed).toMatch(/^threshold: 80$/m);
    expect(parsed).not.toMatch(/threshold: (?!80\b)\d+/);
    const dir = mkdtempSync(path.join(tmpdir(), 'diff-threshold-'));
    const configPath = path.join(dir, 'coverage.yml');
    writeFileSync(
      configPath,
      [
        'threshold: 90',
        'exempt:',
        '  - src/generated/**',
        'baseline:',
        '  workflow: acceptance.yml',
        '  artifact: acceptance-report',
        '  path: test-results/report.json',
        '  branch: develop',
        '',
      ].join('\n'),
    );
    const body = Array.from(
      { length: 10 },
      (_, i) => `export const n${i} = ${i};`,
    );
    const lineHits: Record<number, number> = {};
    for (let i = 1; i <= 10; i += 1) lineHits[i] = i <= 8 ? 1 : 0;
    const at90 = runCli(
      hunk('src/lib/n.ts', 1, body),
      istanbul('src/lib/n.ts', lineHits),
      [],
      configPath,
    );
    const at80 = runCli(
      hunk('src/lib/n.ts', 1, body),
      istanbul('src/lib/n.ts', lineHits),
    );
    expect(at90.status).toBe(1);
    expect(at90.stderr).toContain('80.0% < 90%');
    expect(at80.status).toBe(0);
  });

  it('[AC:I300-6] writes coverage percent and uncovered lines to the step summary', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'diff-sum-'));
    const summary = path.join(dir, 'summary.md');
    const result = runCli(
      hunk('src/lib/n.ts', 1, ['export const a = 1;', 'export const b = 2;']),
      istanbul('src/lib/n.ts', { 1: 1, 2: 0 }),
      ['--summary', summary],
    );
    expect(result.status).toBe(1);
    const body = readFileSync(summary, 'utf8');
    expect(body).toContain('| changed src lines | covered | coverage |');
    expect(body).toContain('src/lib/n.ts:2');
    expect(result.stderr).toContain('src/lib/n.ts:2');
  });
});
