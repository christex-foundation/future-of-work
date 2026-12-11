// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..',
);
const script = path.join(repoRoot, 'scripts/cleanup/check-remove-list.mjs');

const TSCONFIG = `{
  "compilerOptions": {
    "baseUrl": ".",
    "module": "esnext",
    "moduleResolution": "bundler",
    "target": "esnext",
    "jsx": "preserve",
    "strict": true,
    "paths": { "@/*": ["./src/*"] }
  }
}
`;

interface CheckerResult {
  readonly status: number;
  readonly stdout: string;
  readonly stderr: string;
}

interface Fixture {
  readonly list: string;
  readonly guard: string;
  readonly files: Readonly<Record<string, string>>;
  readonly markers?: Readonly<Record<string, string>>;
}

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

const writeFixture = (fixture: Fixture): string => {
  const root = mkdtempSync(path.join(tmpdir(), 'remove-list-'));
  writeFileSync(path.join(root, 'tsconfig.json'), TSCONFIG);
  mkdirSync(path.join(root, 'docs/cleanup'), { recursive: true });
  writeFileSync(path.join(root, 'docs/cleanup/remove-list.txt'), fixture.list);
  writeFileSync(path.join(root, 'docs/cleanup/keep-guard.txt'), fixture.guard);
  for (const [name, body] of Object.entries(fixture.markers ?? {})) {
    const dir = path.join(root, 'docs/cleanup/removed');
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, name), body);
  }
  for (const [rel, body] of Object.entries(fixture.files)) {
    const abs = path.join(root, rel);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(abs, body);
  }
  return root;
};

const guard = `# guard
src/keep/safe.ts
`;

const safeFile = 'export const safe = 1;\n';

/**
 * Builds a `vi.mock` call without leaving that call in this file.
 * The checker scans `tests/`, so a literal call here would count as an importer.
 */
const viMock = (spec: string): string => `vi.mock(${JSON.stringify(spec)});\n`;

describe('check-remove-list', () => {
  const roots: string[] = [];

  afterEach(() => {
    for (const root of roots.splice(0)) {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('[AC:I105-2] fails when a removed file is re-added after its marker exists', () => {
    const root = writeFixture({
      list: 'src/pages/api/hello.ts | F-81 | PR3\n',
      guard,
      markers: { 'F-81.txt': 'chore: remove the hello route\n' },
      files: {
        'src/keep/safe.ts': safeFile,
        'src/pages/api/hello.ts': 'export const hello = 1;\n',
      },
    });
    roots.push(root);

    const result = runChecker(root);

    expect(result.status, result.stderr).toBe(1);
    expect(result.stdout).toContain(
      'removed path exists again: src/pages/api/hello.ts',
    );
    expect(result.stdout.trim().endsWith('OK')).toBe(false);
  });

  it('fails when a kept file vi.mocks an enforced path', () => {
    const root = writeFixture({
      list: 'src/pages/api/hello.ts | F-81 | PR3\n',
      guard,
      markers: { 'F-81.txt': 'chore: remove the hello route\n' },
      files: {
        'src/keep/safe.ts': safeFile,
        'src/pages/api/hello.ts': 'export const hello = 1;\n',
        'src/kept.ts': viMock('@/pages/api/hello'),
      },
    });
    roots.push(root);

    const result = runChecker(root);

    expect(result.status, result.stderr).toBe(1);
    expect(result.stdout).toContain(
      'kept imports removed: src/kept.ts -> src/pages/api/hello.ts',
    );
  });

  it('fails when a kept file imports an enforced path', () => {
    const root = writeFixture({
      list: 'src/pages/api/hello.ts | F-81 | PR3\n',
      guard,
      markers: { 'F-81.txt': 'chore: remove the hello route\n' },
      files: {
        'src/keep/safe.ts': safeFile,
        'src/pages/api/hello.ts': 'export const hello = 1;\n',
        'src/kept.ts':
          "import { hello } from '@/pages/api/hello';\nexport const used = hello;\n",
      },
    });
    roots.push(root);

    const result = runChecker(root);

    expect(result.status, result.stderr).toBe(1);
    expect(result.stdout).toContain(
      'kept imports removed: src/kept.ts -> src/pages/api/hello.ts',
    );
  });

  it('fails on an unresolved import while the feature is still pending', () => {
    const root = writeFixture({
      list: 'src/gone.ts | F-81 | PR3\n',
      guard,
      files: {
        'src/keep/safe.ts': safeFile,
        'src/kept.ts':
          "import { gone } from '@/gone';\nexport const used = gone;\n",
      },
    });
    roots.push(root);

    const result = runChecker(root);

    expect(result.status, result.stderr).toBe(1);
    expect(result.stdout).toContain('unresolved import: src/kept.ts -> @/gone');
    expect(result.stdout).toContain('pending F-81:');
  });

  it('prints the pending line and passes while the feature is not enforced', () => {
    const root = writeFixture({
      list: 'src/pages/api/hello.ts | F-81 | PR3\n',
      guard,
      files: {
        'src/keep/safe.ts': safeFile,
        'src/pages/api/hello.ts': 'export const hello = 1;\n',
        'src/kept.ts':
          "import { hello } from '@/pages/api/hello';\nexport const used = hello;\n",
      },
    });
    roots.push(root);

    const result = runChecker(root);

    expect(result.status, result.stdout + result.stderr).toBe(0);
    expect(result.stdout).toContain(
      'pending F-81: 1 files, 1 kept files import them',
    );
    expect(result.stdout.trim().endsWith('OK')).toBe(true);
  });

  it('fails when a remove-list glob names a guarded path that is already gone', () => {
    const root = writeFixture({
      list: 'src/features/comments/thread.ts | F-67 | PR9\n',
      guard: 'src/features/comments/**\n',
      files: {
        'src/features/comments/other.ts': 'export const other = true;\n',
      },
    });
    roots.push(root);

    const result = runChecker(root);

    expect(result.status, result.stderr).toBe(1);
    expect(result.stdout).toContain(
      'remove-list touches a guarded keep: src/features/comments/thread.ts',
    );
  });

  it('fails when a kept file names an enforced public asset', () => {
    const iconName = ['grant', 'icon.svg'].join('-');
    const root = writeFixture({
      list: `public/assets/${iconName} | F-53 | PR2\n`,
      guard,
      markers: { 'F-53.txt': 'chore: remove grants\n' },
      files: {
        'src/keep/safe.ts': safeFile,
        'src/listing.tsx': `export const icon = '${iconName}';\n`,
      },
    });
    roots.push(root);

    const result = runChecker(root);

    expect(result.status, result.stderr).toBe(1);
    expect(result.stdout).toContain(
      `asset removed: src/listing.tsx -> public/assets/${iconName}`,
    );
  });

  it('fails when a remove-list glob matches a guarded path', () => {
    const root = writeFixture({
      list: 'src/features/comments/** | F-67 | PR9\n',
      guard: 'src/features/comments/**\n',
      files: {
        'src/features/comments/thread.ts': 'export const thread = true;\n',
      },
    });
    roots.push(root);

    const result = runChecker(root);

    expect(result.status, result.stderr).toBe(1);
    expect(result.stdout).toContain(
      'remove-list touches a guarded keep: src/features/comments/thread.ts',
    );
  });

  it('[AC:I105-1] passes on this repo with F-53 enforced', () => {
    const result = runChecker(repoRoot);

    expect(result.status, result.stdout + result.stderr).toBe(0);
    expect(result.stdout.trim().endsWith('OK')).toBe(true);
    expect(result.stdout).not.toContain('pending F-53:');
    expect(result.stdout).not.toContain('kept imports removed');
  });
});
