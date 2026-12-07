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
const script = path.join(repoRoot, 'scripts/ci/check-adr-index.mjs');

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
  const dir = mkdtempSync(path.join(tmpdir(), 'check-adr-'));
  temps.push(dir);
  for (const [rel, body] of Object.entries(files)) {
    const abs = path.join(dir, rel);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(abs, body);
  }
  return dir;
};

const indexTable = (rows: string): string => `# Docs

## Other

| Document | What it answers |
| --- | --- |
| [a](a.md) | x |

## Architecture decision records

| ADR | Title | Status |
| --- | --- | --- |
${rows}
`;

describe('check-adr-index', () => {
  it('accepts the repo index', () => {
    const result = runChecker(repoRoot);

    expect(result.stdout).toBe('OK\n');
    expect(result.status).toBe(0);
  });

  it('fails when an ADR file is missing from the index', () => {
    const root = writeTree({
      'docs/README.md': indexTable(
        '| [0001](adr/0001-record.md) | Record | Accepted |\n',
      ),
      'docs/adr/0001-record.md': '- Status: Accepted\n',
      'docs/adr/0002-other.md': '- Status: Proposed\n',
    });
    const result = runChecker(root);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('not-in-index 0002-other.md');
  });

  it('fails a status outside the template set', () => {
    const root = writeTree({
      'docs/README.md': indexTable(
        '| [0001](adr/0001-record.md) | Record | Draft |\n',
      ),
      'docs/adr/0001-record.md': '- Status: Draft\n',
    });
    const result = runChecker(root);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('status-invalid 0001-record.md Draft');
  });

  it('accepts a skipped number with a reason', () => {
    const root = writeTree({
      'docs/README.md': indexTable(
        '| [0001](adr/0001-record.md) | Record | Accepted |\n| 0002 | — | Skipped. Reserved for a later record |\n',
      ),
      'docs/adr/0001-record.md': '- Status: Accepted\n',
    });
    const result = runChecker(root);

    expect(result.stdout).toBe('OK\n');
    expect(result.status).toBe(0);
  });
});
