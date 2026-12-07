// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { spawnSync } from 'node:child_process';
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

import {
  diffEnvMatrix,
  envRowsForSlot,
  evaluateBurst,
  evaluateEnvExample,
  evaluateHeaders,
  evaluateScan,
  evaluateSmoke,
  exitCodeFor,
  formatCheckReport,
  formatEnvMatrix,
  inventoryNames,
  joinOriginPath,
  parseEnvExampleNames,
  parseNameList,
  parseStagingOrigin,
  redactText,
} from '../../scripts/staging-checks.mjs';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);
const script = path.join(repoRoot, 'scripts/staging-checks.mjs');
const examplePath = path.join(repoRoot, '.env.example');

interface CliResult {
  readonly status: number;
  readonly stdout: string;
  readonly stderr: string;
}

type EnvOverlay = Readonly<Record<string, string | undefined>>;

const temps: string[] = [];

afterEach(() => {
  for (const dir of temps.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

const runCli = (args: readonly string[], env: EnvOverlay = {}): CliResult => {
  const result = spawnSync(process.execPath, [script, ...args], {
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
};

const sample = (
  status: number,
  headers: Record<string, string>,
  text: string,
) => ({
  status,
  headers: new Headers(headers),
  text,
});

describe('redactText', () => {
  it('strips database URLs and userinfo', () => {
    const text = redactText(
      'postgresql://qa:supersecret@db.internal:5432/app?sslmode=require',
    );
    expect(text).toBe('[redacted]');
    expect(text).not.toContain('supersecret');
    expect(text).not.toContain('db.internal');
  });

  it('strips https origins from a mixed sentence', () => {
    const text = redactText(
      'fetch https://staging.example.invalid/healthz failed',
    );
    expect(text).toBe('fetch [redacted] failed');
    expect(text).not.toContain('staging.example.invalid');
  });
});

describe('parseStagingOrigin', () => {
  it('accepts https without a path', () => {
    expect(parseStagingOrigin('https://app.example.invalid')).toEqual({
      ok: true,
      origin: 'https://app.example.invalid',
    });
  });

  it('accepts local http', () => {
    expect(parseStagingOrigin('http://127.0.0.1:3000')).toEqual({
      ok: true,
      origin: 'http://127.0.0.1:3000',
    });
  });

  it('rejects userinfo, query, path, and plain http', () => {
    expect(parseStagingOrigin(undefined).ok).toBe(false);
    expect(parseStagingOrigin('https://user:pw@app.example.invalid').ok).toBe(
      false,
    );
    expect(parseStagingOrigin('https://app.example.invalid/app').ok).toBe(
      false,
    );
    expect(parseStagingOrigin('https://app.example.invalid?x=1').ok).toBe(
      false,
    );
    expect(parseStagingOrigin('http://app.example.invalid').ok).toBe(false);
  });
});

describe('joinOriginPath', () => {
  it('joins an origin and an absolute path', () => {
    expect(joinOriginPath('https://app.example.invalid/', '/healthz')).toBe(
      'https://app.example.invalid/healthz',
    );
  });
});

describe('env matrix', () => {
  it('parses assigned and commented names from .env.example', () => {
    const names = parseEnvExampleNames(`
DATABASE_URL='x'
# UPSTASH_REDIS_REST_URL=
PRIVY_VERIFICATION_KEY="-----BEGIN PUBLIC KEY-----
# note
-----END PUBLIC KEY-----"
`);
    expect(names).toEqual([
      'DATABASE_URL',
      'PRIVY_VERIFICATION_KEY',
      'UPSTASH_REDIS_REST_URL',
    ]);
  });

  it('lists every .env.example name in the inventory', () => {
    const example = readFileSync(examplePath, 'utf8');
    expect(evaluateEnvExample(example).status).toBe('pass');
    const fromFile = parseEnvExampleNames(example);
    const known = new Set(inventoryNames());
    expect(fromFile.every((name) => known.has(name))).toBe(true);
  });

  it('fails when .env.example grows a name the inventory lacks', () => {
    const result = evaluateEnvExample('NEW_SECRET_NAME=x\n');
    expect(result.status).toBe('fail');
    expect(result.detail).toContain('NEW_SECRET_NAME');
  });

  it('reports missing required and present forbidden names', () => {
    const diff = diffEnvMatrix(envRowsForSlot('staging'), [
      'APP_ENV',
      'IS_LOCAL',
    ]);
    expect(diff.missing).toContain('DATABASE_URL');
    expect(diff.missing).toContain('UPSTASH_REDIS_REST_URL');
    expect(diff.forbidden).toEqual(['IS_LOCAL']);
  });

  it('prints names and classes, never values', () => {
    const text = formatEnvMatrix('staging', 'vercel', [
      'APP_ENV',
      'IS_LOCAL',
      'VERCEL_OIDC_TOKEN',
    ]);
    expect(text).toContain('APP_ENV public');
    expect(text).toContain('DATABASE_URL secret');
    expect(text).toContain('missing');
    expect(text).toContain('IS_LOCAL');
    expect(text).toContain('VERCEL_OIDC_TOKEN');
    expect(text).not.toContain('=');
    expect(text).not.toMatch(/postgresql:/);
  });
});

describe('evaluateSmoke', () => {
  it('passes healthz, home, and robots', () => {
    const results = evaluateSmoke({
      '/healthz': sample(
        200,
        { 'cache-control': 'no-store' },
        '{"status":"ok","version":"abc"}',
      ),
      '/': sample(200, {}, '<html></html>'),
      '/robots.txt': sample(200, {}, 'User-agent: *\nDisallow: /'),
    });
    expect(results.every((row) => row.status === 'pass')).toBe(true);
  });

  it('fails a cached or non-ok healthz', () => {
    const results = evaluateSmoke({
      '/healthz': sample(200, { 'cache-control': 'public' }, '{"status":"ok"}'),
      '/': sample(200, {}, ''),
      '/robots.txt': sample(200, {}, 'Disallow: /'),
    });
    const healthz = results.find((row) => row.name === 'healthz');
    expect(healthz?.status).toBe('fail');
  });
});

describe('evaluateHeaders', () => {
  it('checks security, noindex, healthz no-store, and immutable assets', () => {
    const results = evaluateHeaders({
      '/': sample(
        200,
        {
          'strict-transport-security': 'max-age=31536000; includeSubDomains',
          'x-content-type-options': 'nosniff',
          'referrer-policy': 'strict-origin-when-cross-origin',
          'x-frame-options': 'SAMEORIGIN',
          'content-security-policy': "default-src 'self'",
          'x-robots-tag': 'noindex',
        },
        '',
      ),
      '/healthz': sample(200, { 'cache-control': 'no-store' }, ''),
      '/assets/banner/banner.avif': sample(
        200,
        { 'cache-control': 'public, max-age=31536000, immutable' },
        '',
      ),
    });
    expect(results.every((row) => row.status === 'pass')).toBe(true);
  });

  it('fails when noindex is missing', () => {
    const results = evaluateHeaders({
      '/': sample(200, {}, ''),
      '/healthz': sample(200, {}, ''),
      '/assets/banner/banner.avif': sample(200, {}, ''),
    });
    expect(results.some((row) => row.status === 'fail')).toBe(true);
  });
});

describe('evaluateBurst', () => {
  it('passes when unique forged addresses still share a 429', () => {
    const statuses = Array.from({ length: 61 }, (_, i) => (i < 60 ? 400 : 429));
    expect(evaluateBurst(statuses).status).toBe('pass');
  });

  it('fails when forged addresses mint extra buckets', () => {
    expect(evaluateBurst(Array(61).fill(400)).status).toBe('fail');
    expect(evaluateBurst(Array(61).fill(400)).detail).toBe('no-429');
  });
});

describe('evaluateScan', () => {
  it('fails an unseeded database without printing row values', () => {
    const result = evaluateScan([
      { table: 'user', kind: 'present', count: 0 },
      { table: 'user', kind: 'violation', count: 0 },
    ]);
    expect(result.status).toBe('fail');
    expect(result.detail).toBe('unseeded user');
  });

  it('reports violation counts by table', () => {
    const result = evaluateScan([
      { table: 'user', kind: 'present', count: 6 },
      { table: 'user', kind: 'violation', count: 2 },
      { table: 'sponsors', kind: 'violation', count: 1 },
    ]);
    expect(result.status).toBe('fail');
    expect(result.detail).toBe('user:2 sponsors:1');
    expect(result.detail).not.toMatch(/@/);
  });

  it('passes a seeded synthetic-only database', () => {
    expect(
      evaluateScan([
        { table: 'user', kind: 'present', count: 6 },
        { table: 'user', kind: 'violation', count: 0 },
      ]).status,
    ).toBe('pass');
  });
});

describe('formatCheckReport', () => {
  it('redacts secrets in detail lines', () => {
    const text = formatCheckReport([
      {
        name: 'fetch',
        status: 'fail',
        detail: 'postgresql://u:secretpass@host.internal/db',
      },
    ]);
    expect(text).toBe('fail fetch [redacted]\n');
    expect(text).not.toContain('secretpass');
    expect(text).not.toContain('host.internal');
  });

  it('is zero when every row is skip or pass', () => {
    expect(
      exitCodeFor([
        { name: 'a', status: 'skip', detail: 'STAGING_BASE_URL unset' },
        { name: 'b', status: 'pass', detail: 'ok' },
      ]),
    ).toBe(0);
    expect(exitCodeFor([{ name: 'a', status: 'fail', detail: 'no-429' }])).toBe(
      1,
    );
  });
});

describe('staging-checks cli', () => {
  it('skips live checks when STAGING_BASE_URL is unset', () => {
    const result = runCli(['smoke'], { STAGING_BASE_URL: '' });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('skip staging STAGING_BASE_URL unset');
  });

  it('skips the scan when DATABASE_URL is unset', () => {
    const result = runCli(['scan'], { DATABASE_URL: '' });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('skip synthetic-scan DATABASE_URL unset');
  });

  it('does not print a database URL when the scan cannot connect', () => {
    const result = runCli(['scan'], {
      DATABASE_URL: 'postgresql://qa:supersecret@127.0.0.1:1/app',
    });
    expect(result.status).toBe(1);
    expect(result.stdout).toBe('fail synthetic-scan database-error\n');
    expect(result.stdout).not.toContain('supersecret');
    expect(result.stderr).not.toContain('supersecret');
    expect(result.stderr).not.toContain('127.0.0.1');
  });

  it('skips live commands in all when staging env is unset', () => {
    const result = runCli(['all'], {
      STAGING_BASE_URL: '',
      DATABASE_URL: '',
    });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('skip staging STAGING_BASE_URL unset');
    expect(result.stdout).toContain('skip synthetic-scan DATABASE_URL unset');
    expect(result.stdout).not.toMatch(/postgresql:/);
    expect(result.stdout).not.toMatch(/=/);
  });

  it('accepts the repo .env.example inventory', () => {
    const result = runCli(['env-matrix', '--check-example']);
    expect(result.status).toBe(0);
    expect(result.stdout).toMatch(/^pass env-example names \d+\n$/);
  });

  it('compares a names file without printing values', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'env-names-'));
    temps.push(dir);
    const file = path.join(dir, 'names.txt');
    writeFileSync(file, ['APP_ENV', 'IS_LOCAL'].join('\n'));
    const result = runCli([
      'env-matrix',
      '--slot',
      'staging',
      '--names-file',
      file,
    ]);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain('IS_LOCAL');
    expect(result.stdout).toContain('missing');
    expect(result.stdout).not.toMatch(/=/);
  });

  it('rejects a names file line that is not a name, and does not echo it', () => {
    expect(parseNameList('APP_ENV\npostgresql://u:secret@host/db\n').ok).toBe(
      false,
    );
    const dir = mkdtempSync(path.join(tmpdir(), 'env-names-'));
    temps.push(dir);
    const file = path.join(dir, 'names.txt');
    writeFileSync(file, 'postgresql://u:secret@host/db\n');
    const result = runCli(['env-matrix', '--names-file', file]);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain('names-file has a non-name line');
    expect(result.stdout).not.toContain('secret');
    expect(result.stdout).not.toContain('postgresql://');
  });
});
