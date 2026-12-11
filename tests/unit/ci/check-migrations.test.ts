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
const script = path.join(repoRoot, 'scripts/ci/check-migrations.mjs');

interface CheckerResult {
  readonly status: number;
  readonly stdout: string;
  readonly stderr: string;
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

const writeFixture = (migrations: Readonly<Record<string, string>>): string => {
  const root = mkdtempSync(path.join(tmpdir(), 'check-migrations-'));
  for (const [folder, sql] of Object.entries(migrations)) {
    const dir = path.join(root, 'prisma/migrations', folder);
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, 'migration.sql'), sql);
  }
  return root;
};

describe('check-migrations', () => {
  const roots: string[] = [];

  afterEach(() => {
    for (const root of roots.splice(0)) {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('passes an additive migration after the baseline', () => {
    const root = writeFixture({
      '0000_baseline': 'CREATE TABLE "user" (id text);\n',
      '20260101_add_note':
        'ALTER TABLE "user" ADD COLUMN "note" text;\nALTER TABLE "user" ALTER COLUMN "note" SET NOT NULL;\n',
    });
    roots.push(root);

    const result = runChecker(root);

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout.trim()).toBe('OK');
  });

  it('fails a DROP after the baseline without a contract marker', () => {
    const root = writeFixture({
      '0000_baseline': 'CREATE TABLE "user" (id text);\n',
      '20260101_drop_note': 'ALTER TABLE "user" DROP COLUMN "note";\n',
    });
    roots.push(root);

    const result = runChecker(root);

    expect(result.status, result.stderr).toBe(1);
    expect(result.stdout).toContain(
      'unmarked drop: prisma/migrations/20260101_drop_note/migration.sql',
    );
    expect(result.stdout.trim().endsWith('OK')).toBe(false);
  });

  it('fails a RENAME after the baseline without a contract marker', () => {
    const root = writeFixture({
      '0000_baseline': 'CREATE TABLE "user" (id text);\n',
      '20260101_rename_user': 'ALTER TABLE "user" RENAME TO "people";\n',
    });
    roots.push(root);

    const result = runChecker(root);

    expect(result.status, result.stderr).toBe(1);
    expect(result.stdout).toContain(
      'unmarked rename: prisma/migrations/20260101_rename_user/migration.sql',
    );
  });

  it('fails an ALTER COLUMN TYPE after the baseline without a contract marker', () => {
    const root = writeFixture({
      '0000_baseline': 'CREATE TABLE "user" (id text, age int);\n',
      '20260101_widen_age':
        'ALTER TABLE "user" ALTER COLUMN "age" TYPE bigint;\n',
    });
    roots.push(root);

    const result = runChecker(root);

    expect(result.status, result.stderr).toBe(1);
    expect(result.stdout).toContain(
      'unmarked type-change: prisma/migrations/20260101_widen_age/migration.sql',
    );
  });

  it('passes a DROP that carries a -- contract: marker', () => {
    const root = writeFixture({
      '0000_baseline': 'CREATE TABLE "user" (id text, note text);\n',
      '20260101_drop_note':
        '-- contract: readers stopped selecting note\nALTER TABLE "user" DROP COLUMN "note";\n',
    });
    roots.push(root);

    const result = runChecker(root);

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout.trim()).toBe('OK');
  });

  it('exempts DROP, RENAME, and type changes inside 0000_baseline', () => {
    const root = writeFixture({
      '0000_baseline': [
        'CREATE TABLE "user" (id text, note text, age int);',
        'ALTER TABLE "user" DROP COLUMN "note";',
        'ALTER TABLE "user" RENAME TO "people";',
        'ALTER TABLE "people" ALTER COLUMN "age" SET DATA TYPE bigint;',
      ].join('\n'),
    });
    roots.push(root);

    const result = runChecker(root);

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout.trim()).toBe('OK');
  });

  it('ignores DROP inside a comment or string, and does not treat a string -- contract: as a marker', () => {
    const root = writeFixture({
      '0000_baseline': 'CREATE TABLE "user" (id text);\n',
      '20260101_add_note': [
        '-- DROP COLUMN later',
        'ALTER TABLE "user" ADD COLUMN "note" text DEFAULT \'DROP\';',
      ].join('\n'),
      '20260101_drop_age':
        'INSERT INTO "user" (id) VALUES (\'-- contract: no\');\nALTER TABLE "user" DROP COLUMN "age";\n',
    });
    roots.push(root);

    const result = runChecker(root);

    expect(result.status, result.stderr).toBe(1);
    expect(result.stdout).not.toContain('20260101_add_note');
    expect(result.stdout).toContain(
      'unmarked drop: prisma/migrations/20260101_drop_age/migration.sql',
    );
  });

  it('[AC:I111-3] passes on this repo, which only has 0000_baseline', () => {
    const result = runChecker(repoRoot);

    expect(result.status, result.stdout + result.stderr).toBe(0);
    expect(result.stdout.trim()).toBe('OK');
  });
});
