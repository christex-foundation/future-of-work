// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..',
);
const script = path.join(repoRoot, 'scripts/ci/check-readme-headings.mjs');

const REQUIRED = [
  'What the project is',
  'Prerequisites',
  'Setup',
  'Environment variables needed',
  'How to run',
  'How to test',
  'How to deploy',
] as const;

interface CheckerResult {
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

const runChecker = (root: string): CheckerResult => {
  const result = spawnSync(process.execPath, [script, '--root', root], {
    encoding: 'utf8',
  });
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
};

const writeReadme = (body: string): string => {
  const dir = mkdtempSync(path.join(tmpdir(), 'check-readme-'));
  temps.push(dir);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'README.md'), body);
  return dir;
};

const handbook = (headings: readonly string[]): string =>
  `# Future of Work\n\n${headings.map((h) => `## ${h}\n\nText.\n`).join('\n')}`;

describe('check-readme-headings', () => {
  it('[AC:A10] accepts the repo README', () => {
    const result = runChecker(repoRoot);

    expect(result.stdout).toBe('OK\n');
    expect(result.status).toBe(0);
  });

  it('accepts the seven handbook headings', () => {
    const result = runChecker(writeReadme(handbook(REQUIRED)));

    expect(result.stdout).toBe('OK\n');
    expect(result.status).toBe(0);
  });

  it('fails when a heading is missing', () => {
    const withoutDeploy = REQUIRED.filter((h) => h !== 'How to deploy');
    const result = runChecker(writeReadme(handbook(withoutDeploy)));

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('missing-heading How to deploy');
    expect(result.stderr).not.toContain('missing-heading How to test');
  });

  it('ignores headings inside fenced code', () => {
    const fenced = [
      '# Future of Work',
      '',
      '```md',
      handbook(REQUIRED),
      '```',
      '',
    ].join('\n');
    const result = runChecker(writeReadme(fenced));

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('missing-heading What the project is');
  });

  it('fails when README.md is missing', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'check-readme-'));
    temps.push(dir);
    const result = runChecker(dir);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('missing README.md');
  });
});
