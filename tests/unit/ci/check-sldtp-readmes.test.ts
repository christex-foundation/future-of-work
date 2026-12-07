// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, expect, it } from 'vitest';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..',
);
const script = path.join(repoRoot, 'scripts/ci/check-sldtp-readmes.mjs');
const roots: string[] = [];

afterEach(() => {
  for (const dir of roots.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

const runChecker = (
  root: string,
): { readonly status: number; readonly stderr: string } => {
  const result = spawnSync(process.execPath, [script, '--root', root], {
    encoding: 'utf8',
  });
  return {
    status: result.status ?? 1,
    stderr: result.stderr ?? '',
  };
};

it('fails when a first-level src/sldtp folder lacks README.md', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'sldtp-readme-'));
  roots.push(root);
  mkdirSync(path.join(root, 'src/sldtp/auth'), { recursive: true });

  const result = runChecker(root);

  expect(result.status).toBe(1);
  expect(result.stderr).toContain('src/sldtp/auth/README.md');
});

it('passes when every first-level src/sldtp folder has README.md', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'sldtp-readme-'));
  roots.push(root);
  mkdirSync(path.join(root, 'src/sldtp/auth'), { recursive: true });
  writeFileSync(path.join(root, 'src/sldtp/auth/README.md'), '# auth\n');

  const result = runChecker(root);

  expect(result.status).toBe(0);
  expect(result.stderr).toBe('');
});
