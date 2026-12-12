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
const script = path.join(repoRoot, 'scripts/check-ac-tags.mjs');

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
  const dir = mkdtempSync(path.join(tmpdir(), 'ac-tags-'));
  temps.push(dir);
  for (const [rel, body] of Object.entries(files)) {
    const abs = path.join(dir, rel);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(abs, body);
  }
  return dir;
};

describe('check-ac-tags', () => {
  it('passes when a title has one [AC:] tag', () => {
    const root = writeTree({
      'tests/unit/one.test.ts': "it('[AC:#242/I242-5] one tag', () => {});\n",
    });
    const result = runChecker(root);

    expect(result.stdout).toBe('OK\n');
    expect(result.status).toBe(0);
  });

  it('fails when a title has two [AC:] tags', () => {
    const root = writeTree({
      'tests/unit/two.test.ts':
        "it('[AC:#316/I316-4][AC:#127/S5] two tags', () => {});\n",
    });
    const result = runChecker(root);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('tests/unit/two.test.ts:1:');
    expect(result.stdout).toContain('[AC:#316/I316-4]');
    expect(result.stdout).toContain('[AC:#127/S5]');
  });

  it('passes when a title has no [AC:] tag', () => {
    const root = writeTree({
      'tests/unit/none.test.ts': "it('no tag here', () => {});\n",
    });
    const result = runChecker(root);

    expect(result.stdout).toBe('OK\n');
    expect(result.status).toBe(0);
  });

  it('fails when describe and test titles together carry two tags', () => {
    const root = writeTree({
      'tests/acceptance/specs/join.spec.ts': `
test.describe('[AC:#1/A] suite', () => {
  test('[AC:#1/B] case', () => {});
});
`,
    });
    const result = runChecker(root);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('tests/acceptance/specs/join.spec.ts:3:');
    expect(result.stdout).toContain('[AC:#1/A]');
    expect(result.stdout).toContain('[AC:#1/B]');
  });

  it('still sees a later two-tag title after a regex that contains quotes', () => {
    const root = writeTree({
      'tests/unit/regex.test.ts': `
it('before', () => {
  const importRe = /from\\s+['"]([^'"]+)['"]/g;
});
it('[AC:#1/A][AC:#1/B] after regex', () => {});
`,
    });
    const result = runChecker(root);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('tests/unit/regex.test.ts:');
    expect(result.stdout).toContain('[AC:#1/A]');
    expect(result.stdout).toContain('[AC:#1/B]');
  });

  it('fails when ac() stamps two ids on one title', () => {
    const stamped = ['${', "ac('I259-2', 'I259-5')", '}'].join('');
    const root = writeTree({
      'tests/acceptance/ci/gates.test.ts': `it(\`${stamped} audit\`, () => {});\n`,
    });
    const result = runChecker(root);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('tests/acceptance/ci/gates.test.ts:1:');
    expect(result.stdout).toContain('[AC:I259-2]');
    expect(result.stdout).toContain('[AC:I259-5]');
  });
});
