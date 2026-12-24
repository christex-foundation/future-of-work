// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { spawn, spawnSync } from 'node:child_process';
import {
  existsSync,
  readFileSync,
  mkdtempSync,
  writeFileSync,
  rmSync,
} from 'node:fs';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

import {
  assertScanDatabaseUrl,
  clampRemoteText,
  diffEnvMatrix,
  envRowsForSlot,
  evaluateBurst,
  evaluateCacheSample,
  evaluateEnvExample,
  evaluateForgedBurst,
  evaluateHeaders,
  evaluateImage,
  evaluateListing,
  evaluateNoindexGate,
  evaluateScan,
  evaluateSmoke,
  exitCodeFor,
  extractHomeImageHref,
  extractNextStaticPath,
  extractOgImageHref,
  formatCheckReport,
  formatEnvMatrix,
  inventoryNames,
  isAllowedProtectionBypassHost,
  isAllowedSyntheticBounty,
  isAllowedSyntheticEmail,
  isAllowedSyntheticUser,
  joinOriginPath,
  parseEnvExampleNames,
  parseNameList,
  parseNamedOrigin,
  parseStagingOrigin,
  redactText,
  SCAN_RULES,
  vercelCacheControl,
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

const requestHeader = (
  value: string | readonly string[] | undefined,
): string | undefined => (typeof value === 'string' ? value : undefined);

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

const runCliAsync = (
  args: readonly string[],
  env: EnvOverlay = {},
): Promise<CliResult> =>
  new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script, ...args], {
      env: { ...process.env, ...env },
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on('error', reject);
    child.on('close', (status) => {
      resolve({ status: status ?? 1, stdout, stderr });
    });
  });

const sample = (
  status: number,
  headers: Record<string, string>,
  text: string,
) => ({
  status,
  headers: new Headers(headers),
  text,
});

const writeG9Smoke = (req: IncomingMessage, res: ServerResponse): void => {
  const url = req.url ?? '';
  res.setHeader('x-robots-tag', 'noindex');
  res.setHeader('cache-control', 'no-store');
  if (url === '/healthz') {
    res.end('{"status":"ok"}');
    return;
  }
  if (url === '/robots.txt') {
    res.end('User-agent: *\nDisallow: /');
    return;
  }
  if (url.startsWith('/earn/listing/')) {
    res.end('QA open bounty');
    return;
  }
  if (url === '/og.png') {
    res.setHeader('content-type', 'image/png');
    res.end('png');
    return;
  }
  if (url === '/') {
    res.end('<html><meta property="og:image" content="/og.png"></html>');
    return;
  }
  res.end('ok');
};

const CACHE_HOME_HTML =
  '<meta property="og:image" content="/og.png" /><script src="/_next/static/chunks/main.js"></script>';

const serveCacheClasses = (
  htmlCache: string,
  onRequest:
    | ((req: {
        readonly method: string;
        readonly url: string;
        readonly encoding: string;
      }) => void)
    | undefined = undefined,
) =>
  createServer((req, res) => {
    const url = req.url ?? '/';
    onRequest?.({
      method: req.method ?? '',
      url,
      encoding: requestHeader(req.headers['accept-encoding']) ?? '',
    });
    res.setHeader('x-robots-tag', 'noindex');
    if (req.method === 'HEAD') {
      res.setHeader('content-encoding', 'gzip');
    }
    if (url === '/' || url === '') {
      res.setHeader('cache-control', htmlCache);
      res.end(req.method === 'HEAD' ? '' : CACHE_HOME_HTML);
      return;
    }
    if (url.startsWith('/_next/static/')) {
      res.setHeader('cache-control', 'public, max-age=31536000, immutable');
    } else if (url === '/api/user') {
      res.statusCode = 401;
      res.setHeader('cache-control', 'private, no-store');
    } else if (url === '/healthz') {
      res.setHeader('cache-control', 'no-store');
    } else if (url === '/og.png') {
      res.setHeader('cache-control', 'public, max-age=2592000');
    }
    res.end();
  });

const listen = async (
  server: ReturnType<typeof createServer>,
): Promise<string> => {
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });
  const addr = server.address() as AddressInfo;
  return `http://127.0.0.1:${addr.port}`;
};

const closeServer = (server: ReturnType<typeof createServer>): Promise<void> =>
  new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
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

describe('clampRemoteText', () => {
  it('strips control characters and truncates', () => {
    expect(clampRemoteText('ok\n::warning::pwned')).toBe('ok::warning::pwned');
    expect(clampRemoteText('a'.repeat(120))).toHaveLength(80);
  });
});

describe('assertScanDatabaseUrl', () => {
  it('allows local hosts without a staging prefix', () => {
    expect(
      assertScanDatabaseUrl('postgresql://127.0.0.1:5432/app', undefined).ok,
    ).toBe(true);
    expect(assertScanDatabaseUrl('postgresql://localhost/app', '').ok).toBe(
      true,
    );
    expect(assertScanDatabaseUrl('postgresql://[::1]/app', undefined).ok).toBe(
      true,
    );
  });

  it('rejects a remote host without printing secrets', () => {
    const result = assertScanDatabaseUrl(
      'postgresql://qa:supersecret@ep-prod.example.invalid/app',
      undefined,
    );
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('expected fail');
    expect(result.reason).toBe('empty-prefix');
    expect(JSON.stringify(result)).not.toContain('supersecret');
    expect(JSON.stringify(result)).not.toContain('ep-prod');
  });

  it('rejects a local authority with a remote host query', () => {
    const result = assertScanDatabaseUrl(
      'postgresql://127.0.0.1/app?host=ep-prod.example.invalid',
      'ep-staging',
    );
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('expected fail');
    expect(result.reason).toBe('host-mismatch');
  });

  it('accepts a host that matches the staging prefix', () => {
    expect(
      assertScanDatabaseUrl(
        'postgresql://ep-staging.example.invalid/app',
        'ep-staging',
      ).ok,
    ).toBe(true);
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
    expect(parseStagingOrigin('http://preview.vercel.app').ok).toBe(false);
  });
});

describe('parseNamedOrigin', () => {
  it('names the variable in fail reasons', () => {
    expect(parseNamedOrigin(undefined, 'STAGING_URL')).toEqual({
      ok: false,
      reason: 'STAGING_URL unset',
    });
    expect(
      parseNamedOrigin('https://app.example.invalid', 'STAGING_URL'),
    ).toEqual({ ok: true, origin: 'https://app.example.invalid' });
  });
});

describe('isAllowedProtectionBypassHost', () => {
  it('allows a vercel.app preview host and refuses production, lookalikes, and http hosts', () => {
    expect(isAllowedProtectionBypassHost('preview.vercel.app', [], [])).toBe(
      true,
    );
    expect(
      isAllowedProtectionBypassHost(
        'git-branch-team.vercel.app',
        ['app.vercel.app'],
        [],
      ),
    ).toBe(true);
    expect(isAllowedProtectionBypassHost('app.vercel.app', [], [])).toBe(true);
    expect(
      isAllowedProtectionBypassHost('app.vercel.app', ['app.vercel.app'], []),
    ).toBe(false);
    expect(
      isAllowedProtectionBypassHost('x.vercel.app.attacker.example', [], []),
    ).toBe(false);
    expect(isAllowedProtectionBypassHost('127.0.0.1', [], ['127.0.0.1'])).toBe(
      true,
    );
    expect(isAllowedProtectionBypassHost('127.0.0.1', [], [])).toBe(false);
    expect(isAllowedProtectionBypassHost('vercel.app', [], [])).toBe(false);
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

  it('forbids production URL and feepayer on staging', () => {
    const need = (slot: 'staging' | 'preview' | 'development', name: string) =>
      envRowsForSlot(slot).find((row) => row.name === name)?.need;
    expect(need('staging', 'PRODUCTION_DATABASE_URL')).toBe('forbidden');
    expect(need('staging', 'FEEPAYER_PRIVATE_KEY')).toBe('forbidden');
    expect(need('preview', 'FEEPAYER_PRIVATE_KEY')).toBe('forbidden');
    expect(need('development', 'FEEPAYER_PRIVATE_KEY')).toBe('optional');
    const diff = diffEnvMatrix(envRowsForSlot('staging'), [
      'PRODUCTION_DATABASE_URL',
      'FEEPAYER_PRIVATE_KEY',
    ]);
    expect(diff.forbidden).toEqual([
      'FEEPAYER_PRIVATE_KEY',
      'PRODUCTION_DATABASE_URL',
    ]);
    expect(JSON.stringify(diff)).not.toMatch(/=/);
  });

  it('forbids MAIL_CAPTURE and MAIL_CAPTURE_SECRET in production', () => {
    const need = (slot: 'staging' | 'preview' | 'production', name: string) =>
      envRowsForSlot(slot).find((row) => row.name === name)?.need;
    expect(need('staging', 'MAIL_CAPTURE')).toBe('optional');
    expect(need('preview', 'MAIL_CAPTURE')).toBe('optional');
    expect(need('production', 'MAIL_CAPTURE')).toBe('forbidden');
    expect(need('staging', 'MAIL_CAPTURE_SECRET')).toBe('optional');
    expect(need('preview', 'MAIL_CAPTURE_SECRET')).toBe('optional');
    expect(need('production', 'MAIL_CAPTURE_SECRET')).toBe('forbidden');
  });

  it('allows only the three seed subjects in staging', () => {
    const need = (
      slot: 'development' | 'staging' | 'preview' | 'production',
      name: string,
    ) => envRowsForSlot(slot).find((row) => row.name === name)?.need;
    const names = [
      'SEED_TALENT_SUBJECT',
      'SEED_SPONSOR_SUBJECT',
      'SEED_ADMIN_SUBJECT',
    ] as const;
    for (const name of names) {
      expect(need('development', name)).toBe('forbidden');
      expect(need('staging', name)).toBe('optional');
      expect(need('preview', name)).toBe('forbidden');
      expect(need('production', name)).toBe('forbidden');
    }
    const otherSubject = envRowsForSlot('staging').filter((row) =>
      row.name.endsWith('_SUBJECT'),
    );
    expect(otherSubject.map((row) => row.name).sort()).toEqual(
      [...names].sort(),
    );
    const stagingPresent = diffEnvMatrix(envRowsForSlot('staging'), [...names]);
    expect(stagingPresent.forbidden).toEqual([]);
    const productionPresent = diffEnvMatrix(envRowsForSlot('production'), [
      'SEED_TALENT_SUBJECT',
    ]);
    expect(productionPresent.forbidden).toEqual(['SEED_TALENT_SUBJECT']);
  });

  it('requires RESEND_API_KEY only in production and forbids it elsewhere', () => {
    const need = (slot: 'development' | 'staging' | 'preview' | 'production') =>
      envRowsForSlot(slot).find((row) => row.name === 'RESEND_API_KEY')?.need;
    expect(need('development')).toBe('forbidden');
    expect(need('staging')).toBe('forbidden');
    expect(need('preview')).toBe('forbidden');
    expect(need('production')).toBe('required');
  });

  it('passes staging and preview without RESEND_API_KEY', () => {
    for (const slot of ['staging', 'preview'] as const) {
      const rows = envRowsForSlot(slot);
      const required = rows
        .filter((row) => row.need === 'required')
        .map((row) => row.name);
      expect(required).not.toContain('RESEND_API_KEY');
      const diff = diffEnvMatrix(rows, required);
      expect(diff.missing).toEqual([]);
      expect(diff.forbidden).toEqual([]);
    }
  });

  it('fails staging when RESEND_API_KEY is present', () => {
    const rows = envRowsForSlot('staging');
    const required = rows
      .filter((row) => row.need === 'required')
      .map((row) => row.name);
    const diff = diffEnvMatrix(rows, [...required, 'RESEND_API_KEY']);
    expect(diff.forbidden).toEqual(['RESEND_API_KEY']);
    expect(diff.missing).toEqual([]);
  });

  it('treats NEXT_PUBLIC_SITE_URL as optional on preview and required on staging and production', () => {
    const need = (slot: 'development' | 'staging' | 'preview' | 'production') =>
      envRowsForSlot(slot).find((row) => row.name === 'NEXT_PUBLIC_SITE_URL')
        ?.need;
    expect(need('preview')).toBe('optional');
    expect(need('development')).toBe('required');
    expect(need('staging')).toBe('required');
    expect(need('production')).toBe('required');

    const requiredWithoutSiteUrl = (
      slot: 'staging' | 'preview' | 'production',
    ): string[] =>
      envRowsForSlot(slot)
        .filter(
          (row) =>
            row.need === 'required' && row.name !== 'NEXT_PUBLIC_SITE_URL',
        )
        .map((row) => row.name);

    expect(
      diffEnvMatrix(
        envRowsForSlot('preview'),
        requiredWithoutSiteUrl('preview'),
      ).missing,
    ).toEqual([]);
    expect(
      diffEnvMatrix(
        envRowsForSlot('staging'),
        requiredWithoutSiteUrl('staging'),
      ).missing,
    ).toEqual(['NEXT_PUBLIC_SITE_URL']);
    expect(
      diffEnvMatrix(
        envRowsForSlot('production'),
        requiredWithoutSiteUrl('production'),
      ).missing,
    ).toEqual(['NEXT_PUBLIC_SITE_URL']);
  });

  it('lists NEXT_PUBLIC_RPC_URL so staging does not flag it extra', () => {
    const rows = envRowsForSlot('staging');
    expect(rows.find((row) => row.name === 'NEXT_PUBLIC_RPC_URL')?.need).toBe(
      'required',
    );
    const required = rows
      .filter((row) => row.need === 'required')
      .map((row) => row.name);
    const diff = diffEnvMatrix(rows, required);
    expect(diff.extra).not.toContain('NEXT_PUBLIC_RPC_URL');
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

  it('[AC:I134-1] fails healthz when the sample is 503', () => {
    const results = evaluateSmoke({
      '/healthz': sample(
        503,
        { 'cache-control': 'no-store' },
        '{"status":"error"}',
      ),
      '/': sample(200, {}, ''),
      '/robots.txt': sample(200, {}, 'Disallow: /'),
    });
    const healthz = results.find((row) => row.name === 'healthz');
    expect(healthz?.status).toBe('fail');
    expect(healthz?.name).toBe('healthz');
  });
});

describe('G9 smoke extras', () => {
  it('[AC:G9] listing and image', () => {
    expect(
      evaluateListing(sample(200, {}, '<h1>QA open bounty</h1>')).status,
    ).toBe('pass');
    expect(evaluateListing(sample(200, {}, '<h1>other</h1>')).detail).toBe(
      'missing title',
    );
    expect(
      evaluateImage(sample(200, { 'content-type': 'image/webp' }, '')).status,
    ).toBe('pass');
    expect(
      evaluateImage(sample(200, { 'content-type': 'text/html' }, '')).detail,
    ).toBe('text/html');
    expect(extractHomeImageHref('<img src="/_next/image?url=%2Fog.png">')).toBe(
      '/_next/image?url=%2Fog.png',
    );
  });
});

describe('evaluateHeaders', () => {
  const securityHeaders = {
    'strict-transport-security': 'max-age=31536000; includeSubDomains',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'x-frame-options': 'SAMEORIGIN',
    'content-security-policy':
      "frame-ancestors 'self'; base-uri 'self'; object-src 'none'; form-action 'self'",
    'content-security-policy-report-only': "default-src 'self'",
    'x-robots-tag': 'noindex',
  };
  const cacheSamples = {
    '/healthz': sample(200, { 'cache-control': 'no-store' }, ''),
    '/assets/banner/banner.avif': sample(
      200,
      { 'cache-control': 'public, max-age=31536000, immutable' },
      '',
    ),
  };

  it('checks security, noindex, healthz no-store, and immutable assets', () => {
    const results = evaluateHeaders({
      '/': sample(200, securityHeaders, ''),
      ...cacheSamples,
    });
    expect(results.every((row) => row.status === 'pass')).toBe(true);
  });

  it('fails when the report-only CSP header is missing', () => {
    const { 'content-security-policy-report-only': _, ...headers } =
      securityHeaders;
    const results = evaluateHeaders({
      '/': sample(200, headers, ''),
      ...cacheSamples,
    });
    const security = results.find((row) => row.name === 'security-headers');
    expect(security?.status).toBe('fail');
    expect(security?.detail).toBe(
      'missing content-security-policy-report-only',
    );
  });

  it('fails when an enforced CSP directive is missing', () => {
    const results = evaluateHeaders({
      '/': sample(
        200,
        {
          ...securityHeaders,
          'content-security-policy':
            "frame-ancestors 'self'; base-uri 'self'; object-src 'none'",
        },
        '',
      ),
      ...cacheSamples,
    });
    const security = results.find((row) => row.name === 'security-headers');
    expect(security?.status).toBe('fail');
    expect(security?.detail).toBe('missing content-security-policy');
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

describe('evaluateNoindexGate', () => {
  it('passes noindex and fails an indexable origin without echoing the header', () => {
    expect(
      evaluateNoindexGate(sample(200, { 'x-robots-tag': 'noindex' }, '')),
    ).toMatchObject({ status: 'pass', detail: 'noindex' });
    const listed = evaluateNoindexGate(
      sample(200, { 'x-robots-tag': 'all' }, ''),
    );
    expect(listed.status).toBe('fail');
    expect(listed.detail).toBe('indexable');
    expect(listed.detail).not.toContain('all');
    expect(evaluateNoindexGate(sample(200, {}, '')).detail).toBe('unset');
  });
});

describe('evaluateBurst', () => {
  it('passes when the 61st status is 429', () => {
    const statuses = Array.from({ length: 61 }, (_, i) => (i < 60 ? 400 : 429));
    expect(evaluateBurst(statuses).status).toBe('pass');
  });

  it('fails when none of the 61 statuses is 429', () => {
    expect(evaluateBurst(Array(61).fill(400)).status).toBe('fail');
    expect(evaluateBurst(Array(61).fill(400)).detail).toBe('no-429');
  });
});

describe('evaluateForgedBurst', () => {
  it('[AC:S6] passes when the shared bucket stays exhausted', () => {
    const result = evaluateForgedBurst(Array(61).fill(429));
    expect(result.status).toBe('pass');
    expect(result.name).toBe('rate-limit-forged');
  });

  it('[AC:S6] fails when forged headers open a fresh bucket', () => {
    const statuses = Array.from({ length: 61 }, (_, i) => (i < 60 ? 400 : 429));
    const result = evaluateForgedBurst(statuses);
    expect(result.status).toBe('fail');
    expect(result.detail).toBe('fresh-bucket');
  });

  it('[AC:S6] fails when the forged burst never returns 429', () => {
    const result = evaluateForgedBurst(Array(61).fill(400));
    expect(result.status).toBe('fail');
    expect(result.detail).toBe('no-429');
  });
});

describe('cache class', () => {
  const vercel = JSON.parse(
    readFileSync(path.join(repoRoot, 'vercel.json'), 'utf8'),
  ) as unknown;
  const spec = (
    tokens: readonly string[],
    longLived: boolean,
    encoding: boolean,
  ) => ({ tokens, longLived, encoding, ok: 'ok' });

  it('[AC:P12] uses vercel.json needles and rejects public API or a short-lived image', () => {
    expect(vercelCacheControl(vercel, '/api/:path*')).toBe('private, no-store');
    expect(vercelCacheControl(vercel, '/_next/static/:path*')).toContain(
      'immutable',
    );
    expect(vercelCacheControl(vercel, '/')).toContain('s-maxage=60');
    expect(vercelCacheControl(vercel, '/healthz')).toBe('no-store');
    expect(extractNextStaticPath(CACHE_HOME_HTML)).toBe(
      '/_next/static/chunks/main.js',
    );
    expect(extractOgImageHref(CACHE_HOME_HTML)).toBe('/og.png');
    expect(
      evaluateCacheSample(
        'cache-personal',
        sample(
          401,
          { 'cache-control': 'private, no-store', 'content-encoding': 'br' },
          '',
        ),
        spec(['private', 'no-store'], false, true),
      ).status,
    ).toBe('pass');
    expect(
      evaluateCacheSample(
        'cache-personal',
        sample(200, { 'cache-control': 'public, s-maxage=60' }, ''),
        spec(['private', 'no-store'], false, false),
      ).detail,
    ).toContain('public');
    expect(
      evaluateCacheSample(
        'cache-image',
        sample(200, { 'cache-control': 'public, max-age=60' }, ''),
        spec([], true, false),
      ).status,
    ).toBe('fail');
    expect(
      evaluateCacheSample(
        'cache-html',
        sample(200, { 'cache-control': 's-maxage=60' }, ''),
        spec(['s-maxage=60'], false, true),
      ).detail,
    ).toBe('encoding unset');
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

describe('G4 synthetic allowlist', () => {
  const scanSql = (): string => SCAN_RULES.map((rule) => rule[2]).join('\n');

  it('[AC:G4] keeps qa- and example.com rows on the allowlist', () => {
    expect(
      isAllowedSyntheticUser({
        username: 'qa-talent-1',
        email: 'qa-talent-1@example.com',
      }),
    ).toBe(true);
    expect(isAllowedSyntheticEmail('qa-sponsor-alpha@example.com')).toBe(true);
    expect(
      isAllowedSyntheticBounty({
        slug: 'qa-open-bounty',
        sponsorSlug: 'qa-sponsor-alpha',
      }),
    ).toBe(true);
    expect(scanSql()).toContain('%@example.com');
    expect(scanSql()).toContain('qa-%');
  });

  it('[AC:I132-2] allows Privy test users, agent mailboxes, and QA untitled bounties', () => {
    expect(
      isAllowedSyntheticUser({
        username: 'random-handle',
        email: 'test-abc@privy.io',
      }),
    ).toBe(true);
    expect(
      isAllowedSyntheticUser({
        username: null,
        email: 'test-session@privy.io',
      }),
    ).toBe(true);
    expect(
      isAllowedSyntheticUser({
        username: 'agent-handle',
        email:
          'agent+00000000-0000-4000-a000-000000000001@agents.christex.foundation',
      }),
    ).toBe(true);
    expect(
      isAllowedSyntheticBounty({
        slug: 'untitled-draft-1',
        sponsorSlug: 'qa-sponsor-alpha',
      }),
    ).toBe(true);
    const sql = scanSql();
    expect(sql).toContain('test-%@privy.io');
    expect(sql).toContain('agent+%@agents.christex.foundation');
    expect(sql).toContain('untitled-%');
  });

  it('[AC:G4] fails a real external email or a non-synthetic user or bounty', () => {
    expect(
      isAllowedSyntheticUser({
        username: 'qa-talent-1',
        email: 'not-synthetic@gmail.com',
      }),
    ).toBe(false);
    expect(isAllowedSyntheticEmail('not-synthetic@gmail.com')).toBe(false);
    expect(isAllowedSyntheticEmail('someone@privy.io')).toBe(false);
    expect(isAllowedSyntheticEmail('agent@agents.christex.foundation')).toBe(
      false,
    );
    expect(
      isAllowedSyntheticUser({
        username: 'real-user',
        email: 'real-user@example.com',
      }),
    ).toBe(false);
    expect(
      isAllowedSyntheticBounty({
        slug: 'untitled-draft-1',
        sponsorSlug: 'acme-corp',
      }),
    ).toBe(false);
    expect(
      isAllowedSyntheticBounty({
        slug: 'live-listing',
        sponsorSlug: 'qa-sponsor-alpha',
      }),
    ).toBe(false);
    const result = evaluateScan([
      { table: 'user', kind: 'present', count: 6 },
      { table: 'user', kind: 'violation', count: 1 },
    ]);
    expect(result.status).toBe('fail');
    expect(result.detail).toBe('user:1');
    expect(result.detail).not.toContain('gmail');
    expect(result.detail).not.toMatch(/@/);
    expect(scanSql()).not.toContain('gmail.com');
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

  it('collapses remote newlines before echoing', () => {
    const text = formatCheckReport([
      {
        name: 'healthz',
        status: 'fail',
        detail: 'cache no-store\n::warning::pwned',
      },
    ]);
    expect(text).toBe('fail healthz cache no-store::warning::pwned\n');
    expect(text.split('\n')).toHaveLength(2);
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
    for (const command of ['smoke', 'cache'] as const) {
      const result = runCli([command], { STAGING_BASE_URL: '' });
      expect(result.status).toBe(0);
      expect(result.stdout).toContain('skip staging STAGING_BASE_URL unset');
    }
  });

  it('skips the scan when DATABASE_URL is unset', () => {
    const result = runCli(['scan'], { DATABASE_URL: '' });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('skip synthetic-scan DATABASE_URL unset');
  });

  it('does not print a database URL when the scan cannot connect', () => {
    const result = runCli(['scan'], {
      DATABASE_URL: 'postgresql://qa:supersecret@127.0.0.1:1/app',
      STAGING_NEON_ENDPOINT: '',
    });
    expect(result.status).toBe(1);
    expect(result.stdout).toBe('fail synthetic-scan database-error\n');
    expect(result.stdout).not.toContain('supersecret');
    expect(result.stderr).not.toContain('supersecret');
    expect(result.stderr).not.toContain('127.0.0.1');
  });

  it('refuses a remote scan URL before connecting', () => {
    const result = runCli(['scan'], {
      DATABASE_URL: 'postgresql://qa:supersecret@ep-prod.example.invalid/app',
      STAGING_NEON_ENDPOINT: '',
    });
    expect(result.status).toBe(1);
    expect(result.stdout).toBe('fail synthetic-scan empty-prefix\n');
    expect(result.stdout).not.toContain('supersecret');
    expect(result.stdout).not.toContain('ep-prod');
    expect(result.stderr).not.toContain('supersecret');
  });

  it('aborts live HTTP when / is indexable', async () => {
    let hits = 0;
    const server = createServer((_req, res) => {
      hits += 1;
      res.setHeader('x-robots-tag', 'all');
      res.end('ok');
    });
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', resolve);
    });
    const addr = server.address() as AddressInfo;
    try {
      const origin = `http://127.0.0.1:${addr.port}`;
      const burst = await runCliAsync(['rate-limit'], {
        STAGING_BASE_URL: origin,
      });
      expect(burst.status).toBe(1);
      expect(burst.stdout).toBe('fail noindex-gate indexable\n');
      expect(hits).toBe(1);
      const smoke = await runCliAsync(['smoke'], {
        STAGING_BASE_URL: origin,
      });
      expect(smoke.status).toBe(1);
      expect(smoke.stdout).toContain('fail noindex-gate indexable');
      expect(hits).toBe(2);
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
  });

  it('runs smoke after / returns noindex', async () => {
    const paths: string[] = [];
    const server = createServer((req, res) => {
      paths.push(req.url ?? '');
      writeG9Smoke(req, res);
    });
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', resolve);
    });
    const addr = server.address() as AddressInfo;
    try {
      const result = await runCliAsync(['smoke'], {
        STAGING_BASE_URL: `http://127.0.0.1:${addr.port}`,
      });
      expect(result.status).toBe(0);
      expect(result.stdout).toContain('pass healthz');
      expect(result.stdout).toContain('pass listing');
      expect(result.stdout).toContain('pass image');
      expect(result.stdout).not.toContain('signin');
      expect(result.stdout).not.toContain('session');
      expect(result.stdout).not.toContain('email');
      expect(paths.filter((item) => item === '/').length).toBe(1);
      expect(paths).toContain('/healthz');
      expect(paths).toContain('/robots.txt');
      expect(paths).toContain('/earn/listing/qa-open-bounty');
      expect(paths).not.toContain('/earn/signin');
      expect(paths).not.toContain('/api/user');
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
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

  it('passes staging and preview name lists without RESEND_API_KEY', () => {
    for (const slot of ['staging', 'preview'] as const) {
      const dir = mkdtempSync(path.join(tmpdir(), 'env-names-'));
      temps.push(dir);
      const file = path.join(dir, 'names.txt');
      const required = envRowsForSlot(slot)
        .filter((row) => row.need === 'required')
        .map((row) => row.name);
      writeFileSync(file, `${required.join('\n')}\n`);
      const result = runCli([
        'env-matrix',
        '--slot',
        slot,
        '--names-file',
        file,
      ]);
      expect(result.status).toBe(0);
      expect(result.stdout).toContain('pass env-matrix names-match');
      expect(result.stdout).toContain('missing none');
      expect(result.stdout).toContain('forbidden-present none');
    }
  });

  it('passes preview without NEXT_PUBLIC_SITE_URL and fails staging and production', () => {
    const writeRequiredWithoutSiteUrl = (
      slot: 'staging' | 'preview' | 'production',
    ): string => {
      const dir = mkdtempSync(path.join(tmpdir(), 'env-names-'));
      temps.push(dir);
      const file = path.join(dir, 'names.txt');
      const names = envRowsForSlot(slot)
        .filter(
          (row) =>
            row.need === 'required' && row.name !== 'NEXT_PUBLIC_SITE_URL',
        )
        .map((row) => row.name);
      writeFileSync(file, `${names.join('\n')}\n`);
      return file;
    };

    const preview = runCli([
      'env-matrix',
      '--slot',
      'preview',
      '--names-file',
      writeRequiredWithoutSiteUrl('preview'),
    ]);
    expect(preview.status).toBe(0);
    expect(preview.stdout).toContain('pass env-matrix names-match');
    expect(preview.stdout).toContain('missing none');

    for (const slot of ['staging', 'production'] as const) {
      const result = runCli([
        'env-matrix',
        '--slot',
        slot,
        '--names-file',
        writeRequiredWithoutSiteUrl(slot),
      ]);
      expect(result.status).toBe(1);
      expect(result.stdout).toContain('missing NEXT_PUBLIC_SITE_URL');
      expect(result.stdout).not.toMatch(/=/);
    }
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

  it('sends x-vercel-protection-bypass only when VERCEL_AUTOMATION_BYPASS_SECRET is set', async () => {
    const token = 'unit-test-bypass-token';
    const bypass: Array<string | undefined> = [];
    const cookie: Array<string | undefined> = [];
    const server = createServer((req, res) => {
      bypass.push(requestHeader(req.headers['x-vercel-protection-bypass']));
      cookie.push(requestHeader(req.headers['x-vercel-set-bypass-cookie']));
      writeG9Smoke(req, res);
    });
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', resolve);
    });
    const addr = server.address() as AddressInfo;
    try {
      const origin = `http://127.0.0.1:${addr.port}`;
      const unset = await runCliAsync(['smoke'], {
        STAGING_BASE_URL: origin,
        VERCEL_AUTOMATION_BYPASS_SECRET: undefined,
      });
      expect(unset.status).toBe(0);
      const unsetCount = bypass.length;
      expect(unsetCount).toBeGreaterThan(0);
      expect(bypass.every((value) => value === undefined)).toBe(true);
      expect(cookie.every((value) => value === undefined)).toBe(true);
      const set = await runCliAsync(['smoke'], {
        STAGING_BASE_URL: origin,
        VERCEL_AUTOMATION_BYPASS_SECRET: token,
        STAGING_ALLOWED_HOSTS: '127.0.0.1',
      });
      expect(set.status).toBe(0);
      expect(bypass.length).toBeGreaterThan(unsetCount);
      expect(bypass.slice(unsetCount).every((value) => value === token)).toBe(
        true,
      );
      expect(cookie.every((value) => value === undefined)).toBe(true);
      expect(`${unset.stdout}${unset.stderr}`).not.toContain(token);
      expect(`${set.stdout}${set.stderr}`).not.toContain(token);
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
  });

  it('[AC:S6] models one client then a forged-header burst that still hits 429', async () => {
    const token = 'unit-test-bypass-token';
    const og: Array<{
      readonly bypass: string | undefined;
      readonly forwarded: string | undefined;
      readonly realIp: string | undefined;
    }> = [];
    let hits = 0;
    const server = createServer((req, res) => {
      if (req.url === '/api/og/get') {
        hits += 1;
        og.push({
          bypass: requestHeader(req.headers['x-vercel-protection-bypass']),
          forwarded: requestHeader(req.headers['x-forwarded-for']),
          realIp: requestHeader(req.headers['x-real-ip']),
        });
        res.statusCode = hits > 60 ? 429 : 400;
        res.end(hits > 60 ? 'limited' : 'ok');
        return;
      }
      res.setHeader('x-robots-tag', 'noindex');
      res.end('ok');
    });
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', resolve);
    });
    const addr = server.address() as AddressInfo;
    try {
      const result = await runCliAsync(['rate-limit'], {
        STAGING_BASE_URL: `http://127.0.0.1:${addr.port}`,
        VERCEL_AUTOMATION_BYPASS_SECRET: token,
        STAGING_ALLOWED_HOSTS: '127.0.0.1',
      });
      expect(result.status).toBe(0);
      expect(og).toHaveLength(122);
      expect(og.every((row) => row.bypass === token)).toBe(true);
      const first = og.slice(0, 61);
      const forged = og.slice(61);
      expect(first.every((row) => row.forwarded === undefined)).toBe(true);
      expect(first.every((row) => row.realIp === undefined)).toBe(true);
      expect(forged.every((row) => row.forwarded !== undefined)).toBe(true);
      expect(forged.every((row) => row.realIp !== undefined)).toBe(true);
      expect(new Set(forged.map((row) => row.forwarded)).size).toBe(61);
      expect(new Set(forged.map((row) => row.realIp)).size).toBe(61);
      expect(result.stdout).toContain('pass rate-limit');
      expect(result.stdout).toContain('pass rate-limit-forged');
      expect(`${result.stdout}${result.stderr}`).not.toContain(token);
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
  });

  it('does not print VERCEL_AUTOMATION_BYPASS_SECRET when a live fetch fails', async () => {
    const token = 'unit-test-bypass-token';
    const result = await runCliAsync(['smoke'], {
      STAGING_BASE_URL: 'http://127.0.0.1:1',
      VERCEL_AUTOMATION_BYPASS_SECRET: token,
      STAGING_ALLOWED_HOSTS: '127.0.0.1',
    });
    expect(result.status).toBe(1);
    expect(result.stdout).toBe('fail home fetch-failed\n');
    expect(result.stdout).not.toContain(token);
    expect(result.stderr).not.toContain(token);
    expect(result.stderr).not.toContain('x-vercel-protection-bypass');
  });

  it('[AC:I134-1] names healthz when that fetch throws', async () => {
    const server = createServer((req, res) => {
      if (req.url === '/healthz') {
        req.socket.destroy();
        return;
      }
      res.setHeader('x-robots-tag', 'noindex');
      res.end('ok');
    });
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', resolve);
    });
    const addr = server.address() as AddressInfo;
    try {
      const result = await runCliAsync(['smoke'], {
        STAGING_BASE_URL: `http://127.0.0.1:${addr.port}`,
      });
      expect(result.status).toBe(1);
      expect(result.stdout).toBe('fail healthz fetch-failed\n');
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
  });

  it('[AC:P12] HEAD-probes each cache class with Accept-Encoding br, gzip', async () => {
    const seen: Array<{
      readonly method: string;
      readonly url: string;
      readonly encoding: string;
    }> = [];
    const server = serveCacheClasses(
      'public, s-maxage=60, stale-while-revalidate=600',
      (req) => {
        seen.push(req);
      },
    );
    const origin = await listen(server);
    try {
      const result = await runCliAsync(['cache'], { STAGING_BASE_URL: origin });
      expect(result.status).toBe(0);
      expect(result.stdout).toMatch(
        /pass cache-static[\s\S]*pass cache-html[\s\S]*pass cache-personal[\s\S]*pass cache-healthz[\s\S]*pass cache-image/,
      );
      expect(result.stdout).not.toMatch(/https?:\/\//);
      const heads = seen.filter((row) => row.method === 'HEAD');
      expect(heads.map((row) => row.url).sort()).toEqual(
        [
          '/',
          '/_next/static/chunks/main.js',
          '/api/user',
          '/healthz',
          '/og.png',
        ].sort(),
      );
      expect(
        heads.every(
          (row) => row.encoding.includes('br') && row.encoding.includes('gzip'),
        ),
      ).toBe(true);
    } finally {
      await closeServer(server);
    }
  });

  it('[AC:P12] fails when public HTML is missing the vercel.json s-maxage needle', async () => {
    const server = serveCacheClasses('public, max-age=0');
    const origin = await listen(server);
    try {
      const result = await runCliAsync(['cache'], { STAGING_BASE_URL: origin });
      expect(result.status).toBe(1);
      expect(result.stdout).toContain('fail cache-html');
      expect(result.stdout).not.toMatch(/https?:\/\//);
    } finally {
      await closeServer(server);
    }
  });

  it('[AC:I134-1] exits non-zero naming healthz when /healthz returns 503', async () => {
    const server = createServer((req, res) => {
      res.setHeader('x-robots-tag', 'noindex');
      res.setHeader('cache-control', 'no-store');
      if (req.url === '/healthz') {
        res.statusCode = 503;
        res.end('{"status":"error"}');
        return;
      }
      if (req.url === '/robots.txt') {
        res.end('User-agent: *\nDisallow: /');
        return;
      }
      res.end('ok');
    });
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', resolve);
    });
    const addr = server.address() as AddressInfo;
    try {
      const result = await runCliAsync(['smoke'], {
        STAGING_BASE_URL: `http://127.0.0.1:${addr.port}`,
      });
      expect(result.status).toBe(1);
      expect(result.stdout).toContain('fail healthz');
      expect(result.stdout).not.toContain('fail fetch');
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
  });

  it('refuses the bypass secret for production, lookalike, and http hosts before any request', async () => {
    const token = 'unit-test-bypass-token';
    const hits: string[] = [];
    const server = createServer((_req, res) => {
      hits.push('hit');
      res.end('ok');
    });
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', resolve);
    });
    const addr = server.address() as AddressInfo;
    try {
      const local = `http://127.0.0.1:${addr.port}`;
      const production = await runCliAsync(['smoke'], {
        STAGING_BASE_URL: 'https://app.vercel.app',
        VERCEL_AUTOMATION_BYPASS_SECRET: token,
        PRODUCTION_HOST: 'app.vercel.app',
      });
      expect(production.status).toBe(1);
      expect(production.stdout).toBe(
        'fail staging STAGING_BASE_URL host is not allowed\n',
      );
      expect(`${production.stdout}${production.stderr}`).not.toContain(token);

      const lookalike = await runCliAsync(['smoke'], {
        STAGING_BASE_URL: 'https://x.vercel.app.attacker.example',
        VERCEL_AUTOMATION_BYPASS_SECRET: token,
      });
      expect(lookalike.status).toBe(1);
      expect(lookalike.stdout).toBe(
        'fail staging STAGING_BASE_URL host is not allowed\n',
      );
      expect(`${lookalike.stdout}${lookalike.stderr}`).not.toContain(token);

      const remoteHttp = await runCliAsync(['smoke'], {
        STAGING_BASE_URL: 'http://preview.vercel.app',
        VERCEL_AUTOMATION_BYPASS_SECRET: token,
      });
      expect(remoteHttp.status).toBe(0);
      expect(remoteHttp.stdout).toContain('STAGING_BASE_URL must be https');
      expect(`${remoteHttp.stdout}${remoteHttp.stderr}`).not.toContain(token);

      const localDenied = await runCliAsync(['smoke'], {
        STAGING_BASE_URL: local,
        VERCEL_AUTOMATION_BYPASS_SECRET: token,
      });
      expect(localDenied.status).toBe(1);
      expect(localDenied.stdout).toBe(
        'fail staging STAGING_BASE_URL host is not allowed\n',
      );
      expect(hits).toHaveLength(0);
      expect(`${localDenied.stdout}${localDenied.stderr}`).not.toContain(token);
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
  });

  it('[AC:G9] tick.yml verify is a develop-only smoke job with no secrets', () => {
    expect(
      existsSync(path.join(repoRoot, '.github/workflows/staging-smoke.yml')),
    ).toBe(false);
    const acceptance = readFileSync(
      path.join(repoRoot, '.github/workflows/acceptance.yml'),
      'utf8',
    );
    expect(acceptance).not.toContain('\n  verify:\n');
    const workflow = readFileSync(
      path.join(repoRoot, '.github/workflows/tick.yml'),
      'utf8',
    );
    expect(workflow).toContain('\n  verify:\n');
    expect(workflow).toContain(
      "if: github.event_name != 'pull_request' && github.ref == 'refs/heads/develop'",
    );
    expect(workflow).toContain('needs: tick');
    expect(workflow).toContain('node scripts/staging-checks.mjs smoke');
    expect(workflow).toContain('STAGING_BASE_URL:');
    expect(workflow).toContain('vars.STAGING_URL');
    expect(workflow).not.toMatch(/\n {2}ci:\n/);
    expect(workflow).not.toContain('name: ci');
    expect(workflow).not.toContain('gates / evaluate');
    expect(workflow).not.toContain('deployment_status');
    const verifyBlock = workflow.slice(workflow.indexOf('\n  verify:\n'));
    expect(verifyBlock).not.toContain('secrets.');
    expect(verifyBlock).not.toContain('MAIL_CAPTURE_SECRET');
    expect(verifyBlock).not.toContain('VERCEL_AUTOMATION_BYPASS_SECRET');
  });
});
