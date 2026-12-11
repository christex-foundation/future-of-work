// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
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

const writeInventoryRoot = (options: {
  readonly vercel: unknown;
  readonly routes: readonly {
    readonly path: string;
    readonly file: string;
    readonly auth: string;
  }[];
  readonly files?: Readonly<Record<string, string>>;
  readonly inventoryBody?: string;
  readonly skipInventory?: boolean;
}): string => {
  const dir = mkdtempSync(path.join(tmpdir(), 'cache-headers-root-'));
  temps.push(dir);
  writeFileSync(path.join(dir, 'vercel.json'), JSON.stringify(options.vercel));
  if (!options.skipInventory) {
    mkdirSync(path.join(dir, 'docs/architecture'), { recursive: true });
    writeFileSync(
      path.join(dir, 'docs/architecture/route-inventory.json'),
      options.inventoryBody ?? JSON.stringify({ routes: options.routes }),
    );
  }
  for (const [rel, body] of Object.entries(options.files ?? {})) {
    const abs = path.join(dir, rel);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(abs, body);
  }
  return dir;
};

const runCliAtRoot = (dir: string): CliResult => {
  const result = spawnSync(process.execPath, [script, '--root', dir], {
    encoding: 'utf8',
  });
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? '',
  };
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
    rule('/earn/dashboard/:path*', 'private, no-store'),
    rule('/earn/new', 'private, no-store'),
    rule('/earn/claim/:claimCode', 'private, no-store'),
    rule('/api/user', 'private, no-store'),
    rule('/api/wallet/:path*', 'private, no-store'),
    rule('/api/sponsor-dashboard/:path*', 'private, no-store'),
    rule('/api/listings/bookmark/:path*', 'private, no-store'),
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

  it('[AC:P12] fails when a repo-shaped root omits /api/:path* private, no-store', () => {
    const dir = writeInventoryRoot({
      vercel: passingConfig,
      routes: [],
      files: {
        'src/lib/cache-control.ts':
          "export const PERSONAL_CACHE_CONTROL = 'private, no-store';\nexport const PUBLIC_API_CACHE_PREFIXES = ['/api/dynamic-og'] as const;\n",
      },
    });
    const result = runCliAtRoot(dir);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('/api/:path* must be private, no-store');
  });

  it('[AC:P12] fails when a repo-shaped root sets /api/:path* public', () => {
    const dir = writeInventoryRoot({
      vercel: {
        ...passingConfig,
        headers: [
          ...passingConfig.headers,
          rule('/api/:path*', 'public, max-age=60'),
        ],
      },
      routes: [],
      files: {
        'src/lib/cache-control.ts':
          "export const PERSONAL_CACHE_CONTROL = 'private, no-store';\nexport const PUBLIC_API_CACHE_PREFIXES = ['/api/dynamic-og'] as const;\n",
      },
    });
    const result = runCliAtRoot(dir);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('/api/:path* must be private, no-store');
  });

  it('[AC:P12] fails when a non-allowlisted API handler sets public Cache-Control', () => {
    const dir = writeInventoryRoot({
      vercel: {
        ...passingConfig,
        headers: [
          ...passingConfig.headers,
          rule('/api/:path*', 'private, no-store'),
        ],
      },
      routes: [],
      files: {
        'src/lib/cache-control.ts':
          "export const PERSONAL_CACHE_CONTROL = 'private, no-store';\nexport const PUBLIC_API_CACHE_PREFIXES = ['/api/dynamic-og', '/api/token-icon'] as const;\n",
        'src/app/api/secret/route.ts':
          "export async function GET() { return Response.json({}, { headers: { 'Cache-Control': 'public, max-age=60' } }); }\n",
      },
    });
    const result = runCliAtRoot(dir);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain(
      'API route /api/secret sets public Cache-Control but is not on PUBLIC_API_CACHE_PREFIXES',
    );
  });

  it('does not attach cache classes while NODE_ENV is development', async () => {
    vi.stubEnv('APP_ENV', 'test');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://example.test');
    vi.stubEnv('NODE_ENV', 'development');
    vi.resetModules();

    const rules = await loadNextHeaders();

    expect(hasCacheControl(rules, '/_next/static/:path*', 'immutable')).toBe(
      false,
    );
  });

  it('attaches cache classes when NODE_ENV is production', async () => {
    vi.stubEnv('APP_ENV', 'test');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://example.test');
    vi.stubEnv('NODE_ENV', 'production');
    vi.resetModules();

    const rules = await loadNextHeaders();

    expect(hasCacheControl(rules, '/_next/static/:path*', 'immutable')).toBe(
      true,
    );
    expect(hasCacheControl(rules, '/healthz', 'no-store')).toBe(true);
    expect(
      hasCacheControl(rules, '/earn/dashboard/', 'private, no-store'),
    ).toBe(true);
    expect(hasCacheControl(rules, '/earn/new/', 'private, no-store')).toBe(
      true,
    );
    expect(
      hasCacheControl(rules, '/earn/claim/:claimCode/', 'private, no-store'),
    ).toBe(true);
    expect(
      hasCacheControl(
        rules,
        '/api/listings/bookmark/:path*',
        'private, no-store',
      ),
    ).toBe(true);
  });

  it('fails when bookmark status is not no-store', () => {
    const result = runCli(
      writeVercel({
        ...passingConfig,
        headers: passingConfig.headers.filter(
          (item) => !item.source.includes('/api/listings/bookmark'),
        ),
      }),
    );

    expect(result.status).toBe(1);
    expect(result.stdout).toContain(
      'missing no-store for /api/listings/bookmark/status',
    );
  });

  it('fails when an inventory-authenticated route has neither wrapper nor rule', () => {
    const dir = writeInventoryRoot({
      vercel: passingConfig,
      routes: [
        {
          path: '/api/secret',
          file: 'src/app/api/secret/route.ts',
          auth: 'authenticated',
        },
      ],
    });
    const result = runCliAtRoot(dir);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain(
      'authenticated route /api/secret has neither wrapper no-store nor a matching Cache-Control rule',
    );
  });

  it('accepts an inventory-authenticated route covered by a prefix rule', () => {
    const dir = writeInventoryRoot({
      vercel: {
        ...passingConfig,
        headers: [
          ...passingConfig.headers,
          rule('/api/secret/:path*', 'private, no-store'),
        ],
      },
      routes: [
        {
          path: '/api/secret/me',
          file: 'src/app/api/secret/me/route.ts',
          auth: 'authenticated',
        },
      ],
    });
    const result = runCliAtRoot(dir);

    expect(result.status).toBe(0);
    expect(result.stdout).toBe('OK\n');
  });

  it('fails when route-inventory.json is missing', () => {
    const dir = writeInventoryRoot({
      vercel: passingConfig,
      routes: [],
      skipInventory: true,
    });
    const result = runCliAtRoot(dir);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('route-inventory.json missing');
  });

  it('fails when route-inventory.json is not JSON', () => {
    const dir = writeInventoryRoot({
      vercel: passingConfig,
      routes: [],
      inventoryBody: '{',
    });
    const result = runCliAtRoot(dir);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('route inventory is not JSON');
  });

  it('fails when a personal probe is bare no-store', () => {
    const result = runCli(
      writeVercel({
        ...passingConfig,
        headers: passingConfig.headers.map((item) =>
          item.source === '/earn/dashboard/:path*'
            ? rule(item.source, 'no-store')
            : item,
        ),
      }),
    );

    expect(result.status).toBe(1);
    expect(result.stdout).toContain(
      'personal route /earn/dashboard/ needs private, no-store (bare no-store is not enough)',
    );
    expect(result.stdout).not.toContain('/healthz must be no-store');
  });

  it('rejects a wrapper file that only comments private, no-store', () => {
    const dir = writeInventoryRoot({
      vercel: passingConfig,
      routes: [
        {
          path: '/api/legacy/me',
          file: 'src/pages/api/legacy/me.ts',
          auth: 'authenticated',
        },
      ],
      files: {
        'src/features/auth/utils/withAuth.ts':
          '// Cache-Control: private, no-store\nexport const withAuth = (handler) => handler;\n',
        'src/pages/api/legacy/me.ts':
          'export default withAuth(async function handler() {});\n',
      },
    });
    const result = runCliAtRoot(dir);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain(
      'authenticated route /api/legacy/me has neither wrapper no-store nor a matching Cache-Control rule',
    );
  });

  it('fails when a later matching rule is bare no-store', () => {
    const result = runCli(
      writeVercel({
        ...passingConfig,
        headers: [...passingConfig.headers, rule('/earn/:path*', 'no-store')],
      }),
    );

    expect(result.status).toBe(1);
    expect(result.stdout).toContain(
      'personal route /earn/new needs private, no-store (bare no-store is not enough)',
    );
    expect(result.stdout).toContain(
      'personal route /earn/dashboard/ needs private, no-store (bare no-store is not enough)',
    );
  });

  it('rejects an inventory-authenticated route that only mentions withAuth in a comment', () => {
    const dir = writeInventoryRoot({
      vercel: passingConfig,
      routes: [
        {
          path: '/api/commented',
          file: 'src/pages/api/commented.ts',
          auth: 'authenticated',
        },
      ],
      files: {
        'src/features/auth/utils/withAuth.ts':
          "res.setHeader('Cache-Control', 'private, no-store');\n",
        'src/pages/api/commented.ts':
          '/* wrap with withAuth(handler) */\nexport default async function handler() {}\n',
      },
    });
    const result = runCliAtRoot(dir);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain(
      'authenticated route /api/commented has neither wrapper no-store nor a matching Cache-Control rule',
    );
  });

  it('rejects an inventory-authenticated route that only mentions withAuth', () => {
    const dir = writeInventoryRoot({
      vercel: passingConfig,
      routes: [
        {
          path: '/api/mentioned',
          file: 'src/pages/api/mentioned.ts',
          auth: 'authenticated',
        },
      ],
      files: {
        'src/features/auth/utils/withAuth.ts':
          "res.setHeader('Cache-Control', 'private, no-store');\n",
        'src/pages/api/mentioned.ts':
          "import { withAuth } from '@/features/auth/utils/withAuth';\nexport default async function handler() {}\n",
      },
    });
    const result = runCliAtRoot(dir);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain(
      'authenticated route /api/mentioned has neither wrapper no-store nor a matching Cache-Control rule',
    );
  });

  it('rejects an inventory-authenticated route covered only by bare no-store', () => {
    const dir = writeInventoryRoot({
      vercel: {
        ...passingConfig,
        headers: [
          ...passingConfig.headers,
          rule('/api/secret/:path*', 'no-store'),
        ],
      },
      routes: [
        {
          path: '/api/secret/me',
          file: 'src/app/api/secret/me/route.ts',
          auth: 'authenticated',
        },
      ],
    });
    const result = runCliAtRoot(dir);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain(
      'authenticated route /api/secret/me needs private, no-store (bare no-store is not enough)',
    );
  });

  it('fails when the listings count handler sets max-age even if vercel.json is private, no-store', () => {
    const dir = writeInventoryRoot({
      vercel: {
        ...passingConfig,
        headers: [
          ...passingConfig.headers,
          rule('/api/listings/count', 'private, no-store'),
          rule('/api/pro/perks', 'private, no-store'),
        ],
      },
      routes: [],
      files: {
        'src/app/api/listings/count/route.ts':
          "export async function GET() { return Response.json({}, { headers: { 'Cache-Control': 'private, max-age=300' } }); }\n",
        'src/app/api/pro/perks/route.ts':
          "export async function GET() { return Response.json({}, { headers: { 'Cache-Control': 'private, no-store' } }); }\n",
      },
    });
    const result = runCliAtRoot(dir);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain(
      'personal route /api/listings/count needs private, no-store (handler Cache-Control is weaker)',
    );
  });

  it('fails when the pro perks handler omits Cache-Control even if vercel.json is private, no-store', () => {
    const dir = writeInventoryRoot({
      vercel: {
        ...passingConfig,
        headers: [
          ...passingConfig.headers,
          rule('/api/listings/count', 'private, no-store'),
          rule('/api/pro/perks', 'private, no-store'),
        ],
      },
      routes: [],
      files: {
        'src/app/api/listings/count/route.ts':
          "export async function GET() { return Response.json({}, { headers: { 'Cache-Control': 'private, no-store' } }); }\n",
        'src/app/api/pro/perks/route.ts':
          'export async function GET() { return Response.json({}); }\n',
      },
    });
    const result = runCliAtRoot(dir);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('missing no-store for /api/pro/perks');
  });

  it('rejects a listings count handler that only comments private, no-store', () => {
    const dir = writeInventoryRoot({
      vercel: passingConfig,
      routes: [],
      files: {
        'src/app/api/listings/count/route.ts':
          '// Cache-Control: private, no-store\nexport async function GET() { return Response.json({}); }\n',
        'src/app/api/pro/perks/route.ts':
          "export async function GET() { return Response.json({}, { headers: { 'Cache-Control': 'private, no-store' } }); }\n",
      },
    });
    const result = runCliAtRoot(dir);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('missing no-store for /api/listings/count');
  });

  it('accepts withPersonalCache without a handler Cache-Control literal', () => {
    const dir = writeInventoryRoot({
      vercel: passingConfig,
      routes: [],
      files: {
        'src/lib/cache-control.ts':
          "export const PERSONAL_CACHE_CONTROL = 'private, no-store';\nexport const withPersonalCache = (handler) => handler;\n",
        'src/app/api/listings/count/route.ts':
          "import { withPersonalCache } from '@/lib/cache-control';\nexport const GET = withPersonalCache(async () => Response.json({}));\n",
        'src/app/api/pro/perks/route.ts':
          "import { withPersonalCache } from '@/lib/cache-control';\nexport const GET = withPersonalCache(async () => Response.json({}));\n",
      },
    });
    const result = runCliAtRoot(dir);

    expect(result.status).toBe(0);
    expect(result.stdout).toBe('OK\n');
  });

  it('accepts handler-set private, no-store without matching vercel.json rules', () => {
    const dir = writeInventoryRoot({
      vercel: passingConfig,
      routes: [],
      files: {
        'src/app/api/listings/count/route.ts':
          "export async function GET() { return Response.json({}, { headers: { 'Cache-Control': 'private, no-store' } }); }\n",
        'src/app/api/pro/perks/route.ts':
          "export async function GET() { return Response.json({}, { headers: { 'Cache-Control': 'private, no-store' } }); }\n",
      },
    });
    const result = runCliAtRoot(dir);

    expect(result.status).toBe(0);
    expect(result.stdout).toBe('OK\n');
  });

  it('accepts an inventory-authenticated Pages route covered by a wrapper', () => {
    const dir = writeInventoryRoot({
      vercel: passingConfig,
      routes: [
        {
          path: '/api/legacy/me',
          file: 'src/pages/api/legacy/me.ts',
          auth: 'authenticated',
        },
      ],
      files: {
        'src/features/auth/utils/withAuth.ts':
          "res.setHeader('Cache-Control', 'private, no-store');\n",
        'src/pages/api/legacy/me.ts':
          'export default withAuth(async function handler() {});\n',
      },
    });
    const result = runCliAtRoot(dir);

    expect(result.status).toBe(0);
    expect(result.stdout).toBe('OK\n');
  });
});
