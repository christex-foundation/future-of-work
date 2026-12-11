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
const script = path.join(repoRoot, 'scripts/ci/check-ts-ratchet.mjs');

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

const runChecker = (
  root: string,
  extra: readonly string[] = [],
): CheckerResult => {
  const result = spawnSync(
    process.execPath,
    [
      script,
      '--root',
      root,
      '--baseline',
      'scripts/ci/ts-ratchet-baseline.json',
      '--skip-eopt',
      ...extra,
    ],
    { encoding: 'utf8' },
  );
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? '',
  };
};

const writeTree = (files: Readonly<Record<string, string>>): string => {
  const dir = mkdtempSync(path.join(tmpdir(), 'ts-ratchet-'));
  temps.push(dir);
  for (const [rel, body] of Object.entries(files)) {
    const abs = path.join(dir, rel);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(abs, body);
  }
  return dir;
};

const baseline = (counts: Readonly<Record<string, number>>): string =>
  `${JSON.stringify(
    {
      any: 0,
      suppressions: 0,
      exactOptionalPropertyTypes: 0,
      ...counts,
    },
    null,
    2,
  )}\n`;

describe('check-ts-ratchet', () => {
  it('passes a clean tree', () => {
    const root = writeTree({
      'scripts/ci/ts-ratchet-baseline.json': baseline({}),
      'src/ok.ts': 'export const n = 1;\n',
    });
    const result = runChecker(root);

    expect(result.stdout).toBe('OK any=0 suppressions=0\n');
    expect(result.status).toBe(0);
  });

  it('counts explicit any in warning areas and ignores sldtp', () => {
    const root = writeTree({
      'scripts/ci/ts-ratchet-baseline.json': baseline({ any: 1 }),
      'src/legacy.ts': 'export const x: any = 1;\n',
      'src/sldtp/auth/x.ts': 'export const y: any = 1;\n',
      'tests/unit/x.ts': 'export const z: any = 1;\n',
    });
    const result = runChecker(root);

    expect(result.stdout).toBe('OK any=1 suppressions=0\n');
    expect(result.status).toBe(0);
  });

  it('counts type-position any that Biome warns on', () => {
    const root = writeTree({
      'scripts/ci/ts-ratchet-baseline.json': baseline({ any: 4 }),
      'src/forms.ts':
        'export type T<X> = X extends any ? X : never;\n' +
        'export const isAny = (x: unknown): x is any => true;\n' +
        'export const assertsAny = (x: unknown): asserts x is any => {};\n' +
        'export type Pair = [any?, string];\n',
    });
    const result = runChecker(root);

    expect(result.stdout).toBe('OK any=4 suppressions=0\n');
    expect(result.status).toBe(0);
  });

  it('counts any inside template interpolations', () => {
    const root = writeTree({
      'scripts/ci/ts-ratchet-baseline.json': baseline({ any: 1 }),
      'src/copy.ts': 'export const s = `v:${' + '1 as any}`;' + '\n',
    });
    const result = runChecker(root);

    expect(result.stdout).toBe('OK any=1 suppressions=0\n');
    expect(result.status).toBe(0);
  });

  it('does not count any inside strings or comments', () => {
    const root = writeTree({
      'scripts/ci/ts-ratchet-baseline.json': baseline({}),
      'src/copy.ts':
        'export const prompt = "if any";\n// as any\nexport const n = 1;\n',
    });
    const result = runChecker(root);

    expect(result.stdout).toBe('OK any=0 suppressions=0\n');
    expect(result.status).toBe(0);
  });

  it('fails when any rises', () => {
    const root = writeTree({
      'scripts/ci/ts-ratchet-baseline.json': baseline({ any: 0 }),
      'src/legacy.ts': 'export const x: any = 1;\n',
    });
    const result = runChecker(root);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('ratchet-rose any 0 -> 1');
  });

  it('reminds when any falls', () => {
    const root = writeTree({
      'scripts/ci/ts-ratchet-baseline.json': baseline({ any: 2 }),
      'src/legacy.ts': 'export const x: any = 1;\n',
    });
    const result = runChecker(root);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('lower the baseline: any 2 -> 1');
    expect(result.stdout).toContain('OK any=1 suppressions=0');
  });

  it('does not count ts-ignore inside strings', () => {
    const root = writeTree({
      'scripts/ci/ts-ratchet-baseline.json': baseline({}),
      'src/copy.ts': 'export const s = "// @ts-ignore leftover";\n',
    });
    const result = runChecker(root);

    expect(result.stdout).toBe('OK any=0 suppressions=0\n');
    expect(result.status).toBe(0);
  });

  it('bans ts-ignore', () => {
    const root = writeTree({
      'scripts/ci/ts-ratchet-baseline.json': baseline({}),
      'src/bad.ts': '// @ts-ignore leftover\nexport const n = 1;\n',
    });
    const result = runChecker(root);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('ts-ignore src/bad.ts:1');
  });

  it('bans last-line block ts-ignore that tsc honors', () => {
    const root = writeTree({
      'scripts/ci/ts-ratchet-baseline.json': baseline({}),
      'src/bad.ts': '/*\n@ts-ignore */\nexport const n = 1;\n',
    });
    const result = runChecker(root);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('ts-ignore src/bad.ts:2');
  });

  it('bans JSDoc ts-ignore that tsc honors', () => {
    const root = writeTree({
      'scripts/ci/ts-ratchet-baseline.json': baseline({}),
      'src/bad.ts': '/** @ts-ignore */\nexport const n = 1;\n',
    });
    const result = runChecker(root);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('ts-ignore src/bad.ts:1');
  });

  it('requires a reason on ts-expect-error', () => {
    const root = writeTree({
      'scripts/ci/ts-ratchet-baseline.json': baseline({}),
      'src/bad.ts': '// @ts-expect-error\nexport const n = 1;\n',
    });
    const result = runChecker(root);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('ts-expect-error-no-reason src/bad.ts:1');
  });

  it('rejects a star-only ts-expect-error reason', () => {
    const root = writeTree({
      'scripts/ci/ts-ratchet-baseline.json': baseline({}),
      'src/bad.ts': '// @ts-expect-error *\nexport const n = 1;\n',
    });
    const result = runChecker(root);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('ts-expect-error-no-reason src/bad.ts:1');
  });

  it('counts a reasoned ts-expect-error against suppressions', () => {
    const root = writeTree({
      'scripts/ci/ts-ratchet-baseline.json': baseline({ suppressions: 1 }),
      'src/ok.ts':
        '// @ts-expect-error Next.js types omit this option\nexport const n = 1;\n',
    });
    const result = runChecker(root);

    expect(result.stdout).toBe('OK any=0 suppressions=1\n');
    expect(result.status).toBe(0);
  });

  it('[AC:I264-1] fails when exactOptionalPropertyTypes rises', () => {
    const root = writeTree({
      'scripts/ci/ts-ratchet-baseline.json': baseline({
        exactOptionalPropertyTypes: 1,
      }),
      'src/ok.ts': 'export const n = 1;\n',
      'eopt.txt':
        'src/a.ts(1,1): error TS2375: Type X is not assignable.\n' +
        'src/b.ts(2,2): error TS2379: Argument of type Y.\n',
    });
    const result = runChecker(root, [
      '--eopt-from',
      path.join(root, 'eopt.txt'),
    ]);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain(
      'ratchet-rose exactOptionalPropertyTypes 1 -> 2',
    );
  });

  it('[AC:I264-1] passes this repository against the committed baseline', () => {
    const result = runChecker(repoRoot);

    expect(result.stdout, result.stdout).toBe('OK any=302 suppressions=0\n');
    expect(result.status).toBe(0);
  });
});
