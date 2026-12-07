// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);
const script = path.join(repoRoot, 'scripts/check-log-schema.mjs');
const loggerPath = path.join(repoRoot, 'src/lib/server/log/logger.ts');

interface CliResult {
  readonly status: number;
  readonly stdout: string;
}

const temps: string[] = [];

afterEach(() => {
  for (const dir of temps.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

const runCli = (logger: string): CliResult => {
  const result = spawnSync(process.execPath, [script, '--logger', logger], {
    encoding: 'utf8',
  });
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? '',
  };
};

const writeLogger = (body: string): string => {
  const dir = mkdtempSync(path.join(tmpdir(), 'log-schema-'));
  temps.push(dir);
  const file = path.join(dir, 'logger.ts');
  writeFileSync(file, body);
  return file;
};

const envelope = (fields: string): string => `
function write(): void {
  const line = {
    ${fields}
  };
  void line;
}
`;

describe('check-log-schema', () => {
  it('accepts the repo logger', () => {
    const result = runCli(loggerPath);

    expect(result.status).toBe(0);
    expect(result.stdout).toBe('OK\n');
  });

  it('fails when the timestamp field is ts', () => {
    const result = runCli(
      writeLogger(
        envelope(
          `ts: new Date().toISOString(),
    level: 'info',
    msg: 'hello',
    requestId: null,
    env: 'test',`,
        ),
      ),
    );

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('forbidden ts');
    expect(result.stdout).toContain('missing time');
  });

  it('fails when time is missing', () => {
    const result = runCli(
      writeLogger(
        envelope(
          `level: 'info',
    msg: 'hello',
    requestId: null,
    env: 'test',`,
        ),
      ),
    );

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('missing time');
  });

  it('fails on an unknown envelope field', () => {
    const result = runCli(
      writeLogger(
        envelope(
          `time: new Date().toISOString(),
    level: 'info',
    msg: 'hello',
    requestId: null,
    env: 'test',
    foo: 1,`,
        ),
      ),
    );

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('unknown foo');
  });
});
