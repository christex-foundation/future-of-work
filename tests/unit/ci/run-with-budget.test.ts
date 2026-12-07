// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..',
);
const script = path.join(repoRoot, 'scripts/ci/run-with-budget.mjs');

const runBudget = (
  seconds: number,
  command: readonly string[],
): { readonly status: number; readonly stderr: string } => {
  const result = spawnSync(
    process.execPath,
    [script, '--seconds', String(seconds), '--', ...command],
    { encoding: 'utf8' },
  );
  return {
    status: result.status ?? 1,
    stderr: result.stderr ?? '',
  };
};

describe('run-with-budget', () => {
  it('passes a command that finishes inside the budget', () => {
    const result = runBudget(5, [process.execPath, '-e', 'process.exit(0)']);

    expect(result.status, result.stderr).toBe(0);
    expect(result.stderr).toContain('budget 5s');
  });

  it('fails when the command exceeds the budget', () => {
    const result = runBudget(0, [
      process.execPath,
      '-e',
      'Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50)',
    ]);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('budget exceeded');
  });

  it('keeps the command exit status when the command fails', () => {
    const result = runBudget(5, [process.execPath, '-e', 'process.exit(7)']);

    expect(result.status).toBe(7);
  });
});
