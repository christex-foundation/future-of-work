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
const script = path.join(repoRoot, 'scripts/ci/check-spdx.mjs');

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

const runChecker = (root: string, list: string): CheckerResult => {
  const result = spawnSync(
    process.execPath,
    [script, '--root', root, '--name-only', list],
    { encoding: 'utf8' },
  );
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? '',
  };
};

const writeTree = (files: Readonly<Record<string, string>>): string => {
  const dir = mkdtempSync(path.join(tmpdir(), 'check-spdx-'));
  temps.push(dir);
  for (const [rel, body] of Object.entries(files)) {
    const abs = path.join(dir, rel);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(abs, body);
  }
  return dir;
};

describe('check-spdx', () => {
  it('accepts added source files that carry the AGPL SPDX header', () => {
    const root = writeTree({
      'src/lib/ok.ts':
        '// SPDX-License-Identifier: AGPL-3.0-only\nexport const n = 1;\n',
      'added.txt': 'src/lib/ok.ts\n',
    });
    const result = runChecker(root, path.join(root, 'added.txt'));

    expect(result.stdout).toBe('OK\n');
    expect(result.status).toBe(0);
  });

  it('fails an added TypeScript file with no SPDX header', () => {
    const root = writeTree({
      'src/lib/bare.ts': 'export const n = 1;\n',
      'added.txt': 'src/lib/bare.ts\n',
    });
    const result = runChecker(root, path.join(root, 'added.txt'));

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('missing-spdx src/lib/bare.ts');
  });

  it('skips added files that have no comment syntax', () => {
    const root = writeTree({
      'docs/architecture/route-inventory.json': '{}\n',
      'added.txt': 'docs/architecture/route-inventory.json\n',
    });
    const result = runChecker(root, path.join(root, 'added.txt'));

    expect(result.stdout).toBe('OK\n');
    expect(result.status).toBe(0);
  });
});
