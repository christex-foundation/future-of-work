// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..',
);
const script = path.join(repoRoot, 'scripts/ci/check-licenses.mjs');
const repoLicense = path.join(repoRoot, 'LICENSE');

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

const runChecker = (args: readonly string[]): CheckerResult => {
  const result = spawnSync(process.execPath, [script, ...args], {
    encoding: 'utf8',
  });
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? '',
  };
};

const writeTree = (files: Readonly<Record<string, string>>): string => {
  const dir = mkdtempSync(path.join(tmpdir(), 'check-licenses-'));
  temps.push(dir);
  for (const [rel, body] of Object.entries(files)) {
    const abs = path.join(dir, rel);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(abs, body);
  }
  return dir;
};

const licensesJson = (
  groups: Readonly<
    Record<string, readonly { name: string; license: string }[]>
  >,
): string => `${JSON.stringify(groups, null, 2)}\n`;

describe('check-licenses', () => {
  it('accepts the repo LICENSE file', () => {
    const result = runChecker(['--root', repoRoot, '--skip-tree']);

    expect(result.stdout).toBe('OK\n');
    expect(result.status).toBe(0);
  });

  it('fails when LICENSE is not the AGPL-3.0 text', () => {
    const root = writeTree({ LICENSE: 'not the licence\n' });
    const result = runChecker(['--root', root, '--skip-tree']);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('license-file-not-agpl-3.0');
  });

  it('fails a dependency licensed SSPL', () => {
    const root = writeTree({
      LICENSE: readFileSync(repoLicense, 'utf8'),
      'licenses.json': licensesJson({
        'SSPL-1.0': [{ name: 'wiredtiger', license: 'SSPL-1.0' }],
      }),
    });
    const result = runChecker([
      '--root',
      root,
      '--licenses-json',
      path.join(root, 'licenses.json'),
    ]);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('forbidden wiredtiger@? SSPL-1.0');
  });

  it('accepts an allowlisted MIT tree', () => {
    const root = writeTree({
      'licenses.json': licensesJson({
        MIT: [{ name: 'ms', license: 'MIT' }],
      }),
    });
    const result = runChecker([
      '--root',
      root,
      '--skip-file',
      '--licenses-json',
      path.join(root, 'licenses.json'),
    ]);

    expect(result.stdout).toBe('OK\n');
    expect(result.status).toBe(0);
  });

  it('treats MIT OR Apache-2.0 as allowed', () => {
    const root = writeTree({
      'licenses.json': licensesJson({
        '(MIT OR Apache-2.0)': [
          { name: 'some-pkg', license: 'MIT OR Apache-2.0' },
        ],
      }),
    });
    const result = runChecker([
      '--root',
      root,
      '--skip-file',
      '--licenses-json',
      path.join(root, 'licenses.json'),
    ]);

    expect(result.stdout).toBe('OK\n');
    expect(result.status).toBe(0);
  });

  it('does not silently allow MIT OR BSL-1.1', () => {
    const root = writeTree({
      'licenses.json': licensesJson({
        '(MIT OR BSL-1.1)': [{ name: 'mixed', license: 'MIT OR BSL-1.1' }],
      }),
    });
    const result = runChecker([
      '--root',
      root,
      '--skip-file',
      '--licenses-json',
      path.join(root, 'licenses.json'),
    ]);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('needs-decision mixed@? MIT OR BSL-1.1');
  });

  it('passes an excepted package that would otherwise fail', () => {
    const root = writeTree({
      'licenses.json': licensesJson({
        'SSPL-1.0': [{ name: 'wiredtiger', license: 'SSPL-1.0' }],
      }),
      'exceptions.txt': 'wiredtiger\tSSPL-1.0\n',
    });
    const result = runChecker([
      '--root',
      root,
      '--skip-file',
      '--licenses-json',
      path.join(root, 'licenses.json'),
      '--exceptions',
      path.join(root, 'exceptions.txt'),
    ]);

    expect(result.stdout).toBe('OK\n');
    expect(result.status).toBe(0);
  });
});
