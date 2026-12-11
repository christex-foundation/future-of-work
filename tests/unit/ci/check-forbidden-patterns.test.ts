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
const script = path.join(repoRoot, 'scripts/ci/check-forbidden-patterns.mjs');

const deadNeedle = ['sum', 'sub'].join('');
const dbPushNeedle = ['db', 'push'].join(' ');

interface CheckerResult {
  readonly status: number;
  readonly stdout: string;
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
  };
};

const writeTree = (files: Readonly<Record<string, string>>): string => {
  const dir = mkdtempSync(path.join(tmpdir(), 'forbidden-'));
  temps.push(dir);
  for (const [rel, body] of Object.entries(files)) {
    const abs = path.join(dir, rel);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(abs, body);
  }
  return dir;
};

describe('check-forbidden-patterns', () => {
  it('passes a clean tree', () => {
    const root = writeTree({
      'src/ok.ts': 'export const n = 1;\n',
      'package.json': '{}\n',
      'scripts/ok.mjs': 'console.log(1);\n',
    });
    const result = runChecker(root);

    expect(result.stdout).toBe('OK\n');
    expect(result.status).toBe(0);
  });

  it('[AC:I109-1] fails a leftover dead-integration string in src', () => {
    const root = writeTree({
      'src/legacy.ts': `import "${deadNeedle}";\n`,
    });
    const result = runChecker(root);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain(`src/legacy.ts:1: ${deadNeedle}`);
  });

  it('fails db push under scripts', () => {
    const root = writeTree({
      'scripts/migrate.mjs': `console.log(${JSON.stringify(dbPushNeedle)});\n`,
    });
    const result = runChecker(root);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain(`scripts/migrate.mjs:1: ${dbPushNeedle}`);
  });

  it('ignores db push outside .github, scripts, and package.json', () => {
    const root = writeTree({
      'README.md': `${dbPushNeedle} is banned in CI.\n`,
    });
    const result = runChecker(root);

    expect(result.stdout).toBe('OK\n');
    expect(result.status).toBe(0);
  });

  it('[AC:I109-1] passes this repository', () => {
    const result = runChecker(repoRoot);

    expect(result.stdout, result.stdout).toBe('OK\n');
    expect(result.status).toBe(0);
  });
});
