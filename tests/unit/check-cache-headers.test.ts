// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);
const script = path.join(repoRoot, 'scripts/check-cache-headers.mjs');
const vercelPath = path.join(repoRoot, 'vercel.json');

interface CliResult {
  readonly status: number;
  readonly stdout: string;
}

interface CacheHeader {
  readonly key: string;
  readonly value: string;
}

interface CacheRule {
  readonly source: string;
  readonly headers: readonly CacheHeader[];
}

const loadNextHeaders = async (): Promise<readonly CacheRule[]> => {
  const loaded = (await import('../../next.config')) as {
    headers?: () => Promise<readonly CacheRule[]>;
    default?: { headers?: () => Promise<readonly CacheRule[]> };
  };
  const config = loaded.headers ? loaded : loaded.default;
  if (!config?.headers) {
    throw new Error('next.config has no headers()');
  }
  return config.headers();
};

const hasCacheControl = (
  rules: readonly CacheRule[],
  source: string,
  needle: string,
): boolean =>
  rules.some(
    (rule) =>
      rule.source === source &&
      rule.headers.some(
        (header) =>
          header.key.toLowerCase() === 'cache-control' &&
          header.value.includes(needle),
      ),
  );

const temps: string[] = [];

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
  for (const dir of temps.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

const runCli = (vercel: string): CliResult => {
  const result = spawnSync(process.execPath, [script, '--vercel', vercel], {
    encoding: 'utf8',
  });
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? '',
  };
};

const writeVercel = (body: unknown): string => {
  const dir = mkdtempSync(path.join(tmpdir(), 'cache-headers-'));
  temps.push(dir);
  const file = path.join(dir, 'vercel.json');
  writeFileSync(file, JSON.stringify(body));
  return file;
};

const rule = (source: string, value: string): CacheRule => ({
  source,
  headers: [{ key: 'Cache-Control', value }],
});

const passingConfig = {
  installCommand: 'pnpm install --frozen-lockfile',
  regions: ['fra1'],
  headers: [
    rule('/', 'public, s-maxage=60, stale-while-revalidate=600'),
    rule('/_next/static/:path*', 'public, max-age=31536000, immutable'),
    rule('/healthz', 'no-store'),
    rule('/earn/dashboard/:path*', 'no-store'),
  ],
};

describe('check-cache-headers', () => {
  it('accepts the repo vercel.json', () => {
    const result = runCli(vercelPath);

    expect(result.status).toBe(0);
    expect(result.stdout).toBe('OK\n');
  });

  it('fails when the function region is not fra1', () => {
    const result = runCli(
      writeVercel({
        ...passingConfig,
        regions: ['iad1'],
      }),
    );

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('regions must be ["fra1"]');
  });

  it('fails when /healthz is not no-store', () => {
    const result = runCli(
      writeVercel({
        ...passingConfig,
        headers: passingConfig.headers.filter(
          (item) => item.source !== '/healthz',
        ),
      }),
    );

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('/healthz must be no-store');
  });

  it('fails when a cache class is missing', () => {
    const result = runCli(
      writeVercel({
        ...passingConfig,
        headers: passingConfig.headers.filter(
          (item) => item.source !== '/_next/static/:path*',
        ),
      }),
    );

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('missing immutable static class');
  });

  it('fails when dashboard HTML is not no-store', () => {
    const result = runCli(
      writeVercel({
        ...passingConfig,
        headers: passingConfig.headers.filter(
          (item) => !item.source.includes('/earn/dashboard'),
        ),
      }),
    );

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('missing no-store for personal responses');
  });

  it('fails when /api/:path* is no-store', () => {
    const result = runCli(
      writeVercel({
        ...passingConfig,
        headers: [
          ...passingConfig.headers,
          rule('/api/:path*', 'no-store'),
        ],
      }),
    );

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('/api/:path* must not be no-store');
  });

  it('does not attach cache classes while NODE_ENV is development', async () => {
    vi.stubEnv('APP_ENV', 'test');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://example.test');
    vi.stubEnv('NODE_ENV', 'development');
    vi.resetModules();

    const rules = await loadNextHeaders();

    expect(
      hasCacheControl(rules, '/_next/static/:path*', 'immutable'),
    ).toBe(false);
  });

  it('attaches cache classes when NODE_ENV is production', async () => {
    vi.stubEnv('APP_ENV', 'test');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://example.test');
    vi.stubEnv('NODE_ENV', 'production');
    vi.resetModules();

    const rules = await loadNextHeaders();

    expect(
      hasCacheControl(rules, '/_next/static/:path*', 'immutable'),
    ).toBe(true);
    expect(hasCacheControl(rules, '/healthz', 'no-store')).toBe(true);
  });
});
