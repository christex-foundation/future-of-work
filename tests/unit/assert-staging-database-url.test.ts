// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);
const script = path.join(repoRoot, 'scripts/assert-staging-database-url.mjs');
const password = 'secretpass';
const host = 'db.example.invalid';

interface CliResult {
  readonly status: number;
  readonly stdout: string;
  readonly stderr: string;
}

const databaseUrl = (scheme: string, hostname: string): string =>
  `${scheme}://user:${password}@${hostname}/app`;

const runCli = (
  databaseUrlValue: string | undefined,
  prefix: string | undefined,
): CliResult => {
  const env: NodeJS.ProcessEnv = { ...process.env };
  if (databaseUrlValue === undefined) delete env.DATABASE_URL;
  else env.DATABASE_URL = databaseUrlValue;
  if (prefix === undefined) delete env.STAGING_NEON_ENDPOINT;
  else env.STAGING_NEON_ENDPOINT = prefix;

  const result = spawnSync(process.execPath, [script], {
    encoding: 'utf8',
    env,
  });
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
};

const outputAfterMask = (result: CliResult): string => {
  const newline = result.stdout.indexOf('\n');
  const rest = newline === -1 ? '' : result.stdout.slice(newline + 1);
  return `${rest}${result.stderr}`;
};

const expectPasswordOnlyInMask = (result: CliResult, url: string): void => {
  expect(result.stdout.startsWith(`::add-mask::${url}\n`)).toBe(true);
  expect(outputAfterMask(result)).not.toContain(password);
};

describe('assert-staging-database-url', () => {
  it('fails when the url is missing', () => {
    const result = runCli(undefined, host);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toBe('empty-url\n');
  });

  it('fails when the url is empty', () => {
    const result = runCli('', host);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toBe('empty-url\n');
  });

  it('fails when the url is whitespace', () => {
    const result = runCli('   ', host);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe('::add-mask::   \n');
    expect(result.stderr).toBe('empty-url\n');
  });

  it('fails when the prefix is missing', () => {
    const url = databaseUrl('postgresql', host);
    const result = runCli(url, undefined);

    expect(result.status).toBe(1);
    expect(result.stderr).toBe('empty-prefix\n');
    expectPasswordOnlyInMask(result, url);
  });

  it('fails when the prefix is empty', () => {
    const url = databaseUrl('postgresql', host);
    const result = runCli(url, '');

    expect(result.status).toBe(1);
    expect(result.stderr).toBe('empty-prefix\n');
    expectPasswordOnlyInMask(result, url);
  });

  it('fails when the prefix is whitespace', () => {
    const url = databaseUrl('postgresql', host);
    const result = runCli(url, '   ');

    expect(result.status).toBe(1);
    expect(result.stderr).toBe('empty-prefix\n');
    expectPasswordOnlyInMask(result, url);
  });

  it('accepts a postgresql url whose host starts with the prefix', () => {
    const url = databaseUrl('postgresql', host);
    const result = runCli(url, host);

    expect(result.status).toBe(0);
    expect(result.stdout).toBe(`::add-mask::${url}\n`);
    expect(result.stderr).toBe('');
    expect(outputAfterMask(result)).not.toContain(password);
  });

  it('accepts a postgres url whose host starts with the prefix', () => {
    const url = databaseUrl('postgres', host);
    const result = runCli(url, host);

    expect(result.status).toBe(0);
    expect(result.stdout).toBe(`::add-mask::${url}\n`);
    expect(result.stderr).toBe('');
    expect(outputAfterMask(result)).not.toContain(password);
  });

  it('accepts a host that continues past the prefix', () => {
    const url = databaseUrl('postgresql', host);
    const result = runCli(url, 'db.example');

    expect(result.status).toBe(0);
    expect(result.stdout.startsWith('::add-mask::')).toBe(true);
    expect(outputAfterMask(result)).not.toContain(password);
  });

  it('rejects a mysql url', () => {
    const url = databaseUrl('mysql', host);
    const result = runCli(url, host);

    expect(result.status).toBe(1);
    expect(result.stderr).toBe('bad-scheme\n');
    expectPasswordOnlyInMask(result, url);
  });

  it('rejects an http url', () => {
    const url = databaseUrl('http', host);
    const result = runCli(url, host);

    expect(result.status).toBe(1);
    expect(result.stderr).toBe('bad-scheme\n');
    expectPasswordOnlyInMask(result, url);
  });

  it('rejects a host that does not start with the prefix', () => {
    const url = databaseUrl('postgresql', host);
    const result = runCli(url, 'other.example.invalid');

    expect(result.status).toBe(1);
    expect(result.stderr).toBe('host-mismatch\n');
    expectPasswordOnlyInMask(result, url);
  });

  it('rejects a prefix that differs only by case', () => {
    const url = databaseUrl('postgresql', 'DB.example.invalid');
    const result = runCli(url, 'db.example.invalid');

    expect(result.status).toBe(1);
    expect(result.stderr).toBe('host-mismatch\n');
    expectPasswordOnlyInMask(result, url);
  });

  it('rejects an invalid url', () => {
    const url = `postgresql://user:${password}@`;
    const result = runCli(url, host);

    expect(result.status).toBe(1);
    expect(result.stderr).toBe('invalid-url\n');
    expectPasswordOnlyInMask(result, url);
  });
});
