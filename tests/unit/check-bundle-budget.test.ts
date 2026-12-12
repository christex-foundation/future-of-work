import { spawn, spawnSync } from 'node:child_process';
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { randomBytes } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import type { AddressInfo } from 'node:net';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { afterEach, describe, expect, it } from 'vitest';

import {
  eagerFilesFor,
  eagerScriptFilesFromHtml,
  gsspExtraEagerFiles,
  loadableJsFiles,
  nextDataDynamicIds,
  pagesHtmlRel,
} from '../../scripts/check-bundle-budget.mjs';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);
const script = path.join(repoRoot, 'scripts/check-bundle-budget.mjs');

interface CliResult {
  readonly status: number;
  readonly stdout: string;
  readonly stderr: string;
}

const temps: string[] = [];

afterEach(() => {
  for (const dir of temps.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

const runCli = (root: string, extra: readonly string[] = []): CliResult => {
  const result = spawnSync(
    process.execPath,
    [script, '--root', root, ...extra],
    {
      encoding: 'utf8',
    },
  );
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
};

const writeTree = (
  files: Readonly<Record<string, string | Buffer>>,
): string => {
  const dir = mkdtempSync(path.join(tmpdir(), 'bundle-budget-'));
  temps.push(dir);
  for (const [rel, body] of Object.entries(files)) {
    const abs = path.join(dir, rel);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(abs, body);
  }
  return dir;
};

const budgets = (routes: Record<string, object>, extra: object = {}): string =>
  `${JSON.stringify({
    mode: 'report',
    eagerBytes: 204800,
    eagerWarnBytes: 174080,
    totalBytes: 512000,
    forbiddenModules: [
      '@privy-io',
      '@solana/kit',
      '@solana/wallet-adapter',
      'gsap',
      'motion/react',
      '@tiptap',
      'posthog-js',
    ],
    routes,
    ...extra,
  })}\n`;

const manifest = (pages: Record<string, string[]>): string =>
  `${JSON.stringify({
    polyfillFiles: [],
    devFiles: [],
    lowPriorityFiles: ['static/development/_buildManifest.js'],
    rootMainFiles: ['static/chunks/runtime.js'],
    pages,
  })}\n`;

const tiny = "console.log('ok');\n";
const gzipLen = (body: string | Buffer): number => zlib.gzipSync(body).length;

const walkHtmlFiles = (dir: string, found: string[] = []): string[] => {
  if (!existsSync(dir)) return found;
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, ent.name);
    if (ent.isDirectory()) walkHtmlFiles(abs, found);
    else if (ent.name.endsWith('.html')) found.push(abs);
  }
  return found;
};

const freePort = (): Promise<number> =>
  new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo | null;
      const port = addr?.port;
      server.close((error) => {
        if (error) reject(error);
        else if (port === undefined) reject(new Error('no port'));
        else resolve(port);
      });
    });
  });

const waitForUrl = async (url: string, timeoutMs: number): Promise<void> => {
  const start = Date.now();
  let last: unknown;
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return;
      last = res.status;
    } catch (error) {
      last = error;
    }
    await new Promise((resolve) => {
      setTimeout(resolve, 200);
    });
  }
  throw new Error(`timeout waiting for ${url}: ${String(last)}`);
};

/**
 * Route whose eager gzip is `overBy` bytes above a per-route eager cap.
 * Total stays on the global 500 KiB cap so only eager is under test.
 * Pages eager is `_app` plus the page chunk, not `rootMainFiles`.
 */
const writeEagerOverCap = (overBy: number): string => {
  const page = randomBytes(8 * 1024);
  const eager = gzipLen(tiny) + gzipLen(page);
  const cap = eager - overBy;
  if (!Number.isInteger(cap) || cap <= 0) {
    throw new Error(`eager cap ${cap} is not a positive integer`);
  }
  return writeTree({
    'budgets.json': budgets({
      '/': { eagerBytes: cap, totalBytes: 512000 },
    }),
    '.next/build-manifest.json': manifest({
      '/_app': ['static/chunks/pages/_app.js'],
      '/': ['static/chunks/pages/index.js'],
    }),
    '.next/static/chunks/runtime.js': tiny,
    '.next/static/chunks/pages/_app.js': tiny,
    '.next/static/chunks/pages/index.js': page,
  });
};

describe('check-bundle-budget', () => {
  it('passes under budget in enforce', () => {
    const root = writeTree({
      'budgets.json': budgets({ '/': {} }),
      '.next/build-manifest.json': manifest({
        '/_app': ['static/chunks/pages/_app.js'],
        '/': ['static/chunks/pages/index.js'],
      }),
      '.next/static/chunks/runtime.js': tiny,
      '.next/static/chunks/pages/_app.js': tiny,
      '.next/static/chunks/pages/index.js': tiny,
    });
    const result = runCli(root, ['--mode', 'enforce']);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('/\t');
    expect(result.stdout).toMatch(/\tok\n/);
    expect(result.stdout).toContain('\nOK\n');
  });

  it('fails over budget in enforce and passes in report', () => {
    const heavy = randomBytes(220 * 1024);
    const files = {
      'budgets.json': budgets({ '/': {} }),
      '.next/build-manifest.json': manifest({
        '/_app': ['static/chunks/pages/_app.js'],
        '/': ['static/chunks/pages/index.js'],
      }),
      '.next/static/chunks/runtime.js': tiny,
      '.next/static/chunks/pages/_app.js': tiny,
      '.next/static/chunks/pages/index.js': heavy,
    };
    const reportRoot = writeTree(files);
    const enforceRoot = writeTree(files);
    const report = runCli(reportRoot, ['--mode', 'report']);
    const enforce = runCli(enforceRoot, ['--mode', 'enforce']);

    expect(report.status).toBe(0);
    expect(report.stdout).toContain('over-eager');
    expect(report.stdout).toContain('\nOK\n');
    expect(enforce.status).toBe(1);
    expect(enforce.stdout).toContain('over-eager');
    expect(enforce.stdout).toContain('\nFAIL\n');
  });

  it('fails a forbidden module in public eager chunks in both modes', () => {
    const files = {
      'budgets.json': budgets({ '/': { public: true } }),
      '.next/build-manifest.json': manifest({
        '/_app': ['static/chunks/pages/_app.js'],
        '/': ['static/chunks/pages/index.js'],
      }),
      '.next/static/chunks/runtime.js': tiny,
      '.next/static/chunks/pages/_app.js': "import '@privy-io/react-auth';\n",
      '.next/static/chunks/pages/index.js': tiny,
    };
    const report = runCli(writeTree(files), ['--mode', 'report']);
    const enforce = runCli(writeTree(files), ['--mode', 'enforce']);

    expect(report.status).toBe(1);
    expect(report.stdout).toContain('forbidden:@privy-io');
    expect(enforce.status).toBe(1);
    expect(enforce.stdout).toContain('forbidden:@privy-io');
  });

  it('fails a route with no budgets.json entry in both modes', () => {
    const files = {
      'budgets.json': budgets({ '/': {} }),
      '.next/build-manifest.json': manifest({
        '/_app': ['static/chunks/pages/_app.js'],
        '/': ['static/chunks/pages/index.js'],
        '/earn': ['static/chunks/pages/earn.js'],
      }),
      '.next/static/chunks/runtime.js': tiny,
      '.next/static/chunks/pages/_app.js': tiny,
      '.next/static/chunks/pages/index.js': tiny,
      '.next/static/chunks/pages/earn.js': tiny,
    };
    const report = runCli(writeTree(files), ['--mode', 'report']);
    const enforce = runCli(writeTree(files), ['--mode', 'enforce']);

    expect(report.status).toBe(1);
    expect(report.stdout).toContain('/earn');
    expect(report.stdout).toContain('missing');
    expect(enforce.status).toBe(1);
    expect(enforce.stdout).toContain('missing');
  });

  it('passes an over-budget route in enforce when under its exception cap', () => {
    const heavy = randomBytes(220 * 1024);
    const root = writeTree({
      'budgets.json': budgets(
        { '/': {} },
        {
          exceptions: [
            {
              route: '/',
              eagerBytes: 400000,
              totalBytes: 600000,
              reason: 'Home still over 200 KiB eager after the diet.',
            },
          ],
        },
      ),
      '.next/build-manifest.json': manifest({
        '/_app': ['static/chunks/pages/_app.js'],
        '/': ['static/chunks/pages/index.js'],
      }),
      '.next/static/chunks/runtime.js': tiny,
      '.next/static/chunks/pages/_app.js': tiny,
      '.next/static/chunks/pages/index.js': heavy,
    });
    const result = runCli(root, ['--mode', 'enforce']);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('excepted-eager');
    expect(result.stdout).toContain('Routes still over budget:');
    expect(result.stdout).toContain('\nOK\n');
  });

  it('fails when measured size exceeds the exception cap', () => {
    const heavy = randomBytes(220 * 1024);
    const root = writeTree({
      'budgets.json': budgets(
        { '/': {} },
        {
          exceptions: [
            {
              route: '/',
              eagerBytes: 205000,
              totalBytes: 512001,
              reason: 'Cap below the gzipped page chunk.',
            },
          ],
        },
      ),
      '.next/build-manifest.json': manifest({
        '/_app': ['static/chunks/pages/_app.js'],
        '/': ['static/chunks/pages/index.js'],
      }),
      '.next/static/chunks/runtime.js': tiny,
      '.next/static/chunks/pages/_app.js': tiny,
      '.next/static/chunks/pages/index.js': heavy,
    });
    const result = runCli(root, ['--mode', 'enforce']);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('over-eager-cap');
    expect(result.stdout).toContain('\nFAIL\n');
  });

  it('fails a stale exception once the route meets the global budget', () => {
    const root = writeTree({
      'budgets.json': budgets(
        { '/': {} },
        {
          exceptions: [
            {
              route: '/',
              eagerBytes: 300000,
              totalBytes: 600000,
              reason: 'Stale after a later cut.',
            },
          ],
        },
      ),
      '.next/build-manifest.json': manifest({
        '/_app': ['static/chunks/pages/_app.js'],
        '/': ['static/chunks/pages/index.js'],
      }),
      '.next/static/chunks/runtime.js': tiny,
      '.next/static/chunks/pages/_app.js': tiny,
      '.next/static/chunks/pages/index.js': tiny,
    });
    const result = runCli(root, ['--mode', 'enforce']);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('stale-exception');
    expect(result.stdout).toContain('\nFAIL\n');
  });

  it('fails a forbidden module even when the route has a size exception', () => {
    const heavy = randomBytes(220 * 1024);
    const root = writeTree({
      'budgets.json': budgets(
        { '/': { public: true } },
        {
          exceptions: [
            {
              route: '/',
              eagerBytes: 400000,
              totalBytes: 600000,
              reason: 'Size exception does not cover forbidden modules.',
            },
          ],
        },
      ),
      '.next/build-manifest.json': manifest({
        '/_app': ['static/chunks/pages/_app.js'],
        '/': ['static/chunks/pages/index.js'],
      }),
      '.next/static/chunks/runtime.js': tiny,
      '.next/static/chunks/pages/_app.js': "import '@tiptap/react';\n",
      '.next/static/chunks/pages/index.js': heavy,
    });
    const result = runCli(root, ['--mode', 'enforce']);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('forbidden:@tiptap');
  });

  it('fails when precacheGzipBytes is set and public/sw.js is missing', () => {
    const root = writeTree({
      'budgets.json': budgets({ '/': {} }, { precacheGzipBytes: 307200 }),
      '.next/build-manifest.json': manifest({
        '/_app': ['static/chunks/pages/_app.js'],
        '/': ['static/chunks/pages/index.js'],
      }),
      '.next/static/chunks/runtime.js': tiny,
      '.next/static/chunks/pages/_app.js': tiny,
      '.next/static/chunks/pages/index.js': tiny,
    });
    const result = runCli(root, ['--mode', 'enforce']);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('missing public/sw.js');
  });

  it('passes a shell precache under the gzip cap', () => {
    const root = writeTree({
      'budgets.json': budgets({ '/': {} }, { precacheGzipBytes: 307200 }),
      '.next/build-manifest.json': manifest({
        '/_app': ['static/chunks/pages/_app.js'],
        '/': ['static/chunks/pages/index.js'],
      }),
      '.next/static/chunks/runtime.js': tiny,
      '.next/static/chunks/pages/_app.js': tiny,
      '.next/static/chunks/pages/index.js': tiny,
      'public/offline.html': '<html><body>offline</body></html>\n',
      'public/sw.js': 'var g=[{revision:"abc",url:"/offline.html"}];\n',
    });
    const result = runCli(root, ['--mode', 'enforce']);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('precache gzip');
    expect(result.stdout).toContain('1 urls');
    expect(result.stdout).toContain('\nOK\n');
  });

  it('fails when the precache omits /offline.html', () => {
    const root = writeTree({
      'budgets.json': budgets({ '/': {} }, { precacheGzipBytes: 307200 }),
      '.next/build-manifest.json': manifest({
        '/_app': ['static/chunks/pages/_app.js'],
        '/': ['static/chunks/pages/index.js'],
      }),
      '.next/static/chunks/runtime.js': tiny,
      '.next/static/chunks/pages/_app.js': tiny,
      '.next/static/chunks/pages/index.js': tiny,
      'public/sw.js': 'precacheEntries:[{"revision":"abc","url":"/"}];\n',
      'public/index.html': '<html></html>\n',
    });
    const result = runCli(root, ['--mode', 'report']);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('missing /offline.html');
  });

  it('fails when the precache gzip exceeds the cap', () => {
    const offline = randomBytes(4 * 1024);
    const sw = 'var g=[{revision:"abc",url:"/offline.html"}];\n';
    const precache = gzipLen(offline) + gzipLen(sw);
    const root = writeTree({
      'budgets.json': budgets(
        { '/': {} },
        { precacheGzipBytes: Math.max(1, precache - 1025) },
      ),
      '.next/build-manifest.json': manifest({
        '/_app': ['static/chunks/pages/_app.js'],
        '/': ['static/chunks/pages/index.js'],
      }),
      '.next/static/chunks/runtime.js': tiny,
      '.next/static/chunks/pages/_app.js': tiny,
      '.next/static/chunks/pages/index.js': tiny,
      'public/offline.html': offline,
      'public/sw.js': sw,
    });
    const result = runCli(root, ['--mode', 'enforce']);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('precache over 300 KiB gzip');
  });

  it('passes when eager gzip is exactly 1024 B over the cap', () => {
    const result = runCli(writeEagerOverCap(1024), ['--mode', 'enforce']);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('jitter tolerance 1024 B');
    expect(result.stdout).not.toContain('over-eager');
    expect(result.stdout).toContain('\nOK\n');
  });

  it('fails when eager gzip is 1025 B over the cap', () => {
    const result = runCli(writeEagerOverCap(1025), ['--mode', 'enforce']);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('jitter tolerance 1024 B');
    expect(result.stdout).toContain('over-eager');
    expect(result.stdout).toContain('\nFAIL\n');
  });

  it('passes when eager gzip is under the cap', () => {
    const result = runCli(writeEagerOverCap(-1), ['--mode', 'enforce']);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('jitter tolerance 1024 B');
    expect(result.stdout).toMatch(/\tok\n/);
    expect(result.stdout).toContain('\nOK\n');
  });

  it('[AC:#119/P1] Pages route eager files equal that route HTML script tags', () => {
    const fixtureDir = path.join(
      repoRoot,
      'tests/unit/fixtures/pages-route-eager',
    );
    const buildManifest = JSON.parse(
      readFileSync(path.join(fixtureDir, 'build-manifest.json'), 'utf8'),
    ) as {
      readonly rootMainFiles: readonly string[];
      readonly lowPriorityFiles: readonly string[];
      readonly polyfillFiles: readonly string[];
    };
    const listed = JSON.parse(
      readFileSync(path.join(fixtureDir, 'html-script-srcs.json'), 'utf8'),
    ) as {
      readonly route: string;
      readonly scriptSrcs: readonly string[];
      readonly nomoduleSrcs: readonly string[];
      readonly notScriptSrcs: readonly string[];
    };
    const html = readFileSync(path.join(fixtureDir, 'signin.html'), 'utf8');
    const htmlEager = [...eagerScriptFilesFromHtml(html)].sort();
    const checkerEager = [
      ...eagerFilesFor(buildManifest, {}, listed.route, html),
    ].sort();
    const listedEager = listed.scriptSrcs
      .map((src) => src.replace(/^\/_next\//, ''))
      .sort();

    expect(checkerEager).toEqual(htmlEager);
    expect(htmlEager).toEqual(listedEager);
    expect(htmlEager).toEqual([
      'static/build/_buildManifest.js',
      'static/build/_ssgManifest.js',
      'static/chunks/framework.js',
      'static/chunks/header-login.js',
      'static/chunks/header-wallet.js',
      'static/chunks/layout-footer.js',
      'static/chunks/main.js',
      'static/chunks/pages/_app.js',
      'static/chunks/pages/earn/signin.js',
      'static/chunks/polyfills.js',
    ]);
    for (const file of buildManifest.rootMainFiles) {
      expect(checkerEager).not.toContain(file);
    }
    for (const src of listed.notScriptSrcs) {
      expect(htmlEager).not.toContain(src.replace(/^\/_next\//, ''));
    }
    expect(htmlEager.join('\n')).not.toContain('prefetch');
  });

  const builtSigninHtml = path.join(
    repoRoot,
    '.next',
    pagesHtmlRel('/earn/signin'),
  );

  const builtManifest = path.join(repoRoot, '.next/build-manifest.json');
  const builtAllLoadable = path.join(
    repoRoot,
    '.next/server/pages/earn/all/react-loadable-manifest.json',
  );

  it.skipIf(!existsSync(builtSigninHtml))(
    '[AC:#119/P1] built /earn/signin eager files equal HTML script tags',
    () => {
      const html = readFileSync(builtSigninHtml, 'utf8');
      const buildManifest = JSON.parse(
        readFileSync(path.join(repoRoot, '.next/build-manifest.json'), 'utf8'),
      ) as {
        readonly rootMainFiles: readonly string[];
      };
      const appManifestPath = path.join(
        repoRoot,
        '.next/app-build-manifest.json',
      );
      const appPages = existsSync(appManifestPath)
        ? ((
            JSON.parse(readFileSync(appManifestPath, 'utf8')) as {
              readonly pages: Record<string, readonly string[]> | undefined;
            }
          ).pages ?? {})
        : {};
      const htmlEager = [...eagerScriptFilesFromHtml(html)].sort();
      const checkerEager = [
        ...eagerFilesFor(buildManifest, appPages, '/earn/signin', html),
      ].sort();

      expect(htmlEager.length).toBeGreaterThan(0);
      expect(checkerEager).toEqual(htmlEager);
      const htmlSet = new Set(htmlEager);
      for (const file of buildManifest.rootMainFiles ?? []) {
        if (!htmlSet.has(file)) {
          expect(checkerEager).not.toContain(file);
        }
      }
      const nextDir = path.join(repoRoot, '.next');
      const eagerBytes = htmlEager.reduce((sum, rel) => {
        const abs = path.join(nextDir, rel);
        return existsSync(abs)
          ? sum + zlib.gzipSync(readFileSync(abs)).length
          : sum;
      }, 0);
      expect(eagerBytes).toBeGreaterThan(190 * 1024);
      expect(eagerBytes).toBeLessThan(205 * 1024);
    },
  );

  it.skipIf(!existsSync(builtManifest) || !existsSync(builtAllLoadable))(
    '[AC:#119/P1] GSSP /earn/all eager files equal live HTML script tags',
    async () => {
      const port = await freePort();
      const origin = `http://127.0.0.1:${port}`;
      const child = spawn(
        process.execPath,
        [
          path.join(repoRoot, 'node_modules/next/dist/bin/next'),
          'start',
          '-H',
          '127.0.0.1',
          '-p',
          String(port),
        ],
        {
          cwd: repoRoot,
          env: {
            ...process.env,
            NODE_ENV: 'production',
            APP_ENV: 'development',
            NEXT_PUBLIC_SITE_URL: origin,
            DATABASE_URL:
              process.env.DATABASE_URL ??
              'postgresql://build:build@127.0.0.1:5432/build',
            DATABASE_URL_UNPOOLED:
              process.env.DATABASE_URL_UNPOOLED ??
              'postgresql://build:build@127.0.0.1:5432/build',
            NEXT_PUBLIC_PRIVY_APP_ID:
              process.env.NEXT_PUBLIC_PRIVY_APP_ID ??
              'build-placeholder-0000000',
            PRIVY_APP_SECRET:
              process.env.PRIVY_APP_SECRET ?? 'build-placeholder',
            PRIVY_VERIFICATION_KEY:
              process.env.PRIVY_VERIFICATION_KEY ?? 'build-placeholder',
            WEBHOOK_SECRET:
              process.env.WEBHOOK_SECRET ?? 'whsec_YnVpbGQtcGxhY2Vob2xkZXI=',
            NEXT_PUBLIC_RPC_URL:
              process.env.NEXT_PUBLIC_RPC_URL ?? 'example.invalid',
            NEXT_PUBLIC_RPC_WS_URL:
              process.env.NEXT_PUBLIC_RPC_WS_URL ?? 'wss://example.invalid',
            STEP_UP_COOKIE_SECRET:
              process.env.STEP_UP_COOKIE_SECRET ?? 'a'.repeat(32),
            SKIP_EMAIL_VALIDATION: 'true',
            NEXT_TELEMETRY_DISABLED: '1',
          },
          stdio: 'pipe',
        },
      );
      try {
        await waitForUrl(`${origin}/earn/all`, 30_000);
        const res = await fetch(`${origin}/earn/all`);
        expect(res.ok).toBe(true);
        const html = await res.text();
        const liveEager = [...eagerScriptFilesFromHtml(html)].sort();
        const nextDir = path.join(repoRoot, '.next');
        const buildManifest = JSON.parse(
          readFileSync(path.join(nextDir, 'build-manifest.json'), 'utf8'),
        ) as object;
        const appManifestPath = path.join(nextDir, 'app-build-manifest.json');
        const appPages = existsSync(appManifestPath)
          ? ((
              JSON.parse(readFileSync(appManifestPath, 'utf8')) as {
                readonly pages: Record<string, readonly string[]> | undefined;
              }
            ).pages ?? {})
          : {};
        const reconstruct = eagerFilesFor(buildManifest, appPages, '/earn/all');
        const pageLoadable = JSON.parse(
          readFileSync(builtAllLoadable, 'utf8'),
        ) as object;
        const appLoadablePath = path.join(
          nextDir,
          'server/pages/_app/react-loadable-manifest.json',
        );
        const appLoadable = existsSync(appLoadablePath)
          ? (JSON.parse(readFileSync(appLoadablePath, 'utf8')) as object)
          : {};
        const defaultGroupIds = [
          ...new Set(
            walkHtmlFiles(path.join(nextDir, 'server/pages')).flatMap((abs) => {
              const ids = nextDataDynamicIds(readFileSync(abs, 'utf8'));
              return ids.length > 1 ? ids : [];
            }),
          ),
        ];
        const checkerEager = [
          ...reconstruct,
          ...gsspExtraEagerFiles(
            reconstruct,
            pageLoadable,
            appLoadable,
            defaultGroupIds,
          ),
        ].sort();

        expect(liveEager.length).toBeGreaterThan(reconstruct.size);
        expect(checkerEager).toEqual(liveEager);
        expect(loadableJsFiles(pageLoadable).size).toBeGreaterThan(0);
      } finally {
        child.kill('SIGTERM');
        await new Promise((resolve) => {
          setTimeout(resolve, 300);
        });
        if (child.exitCode === null && child.signalCode === null) {
          child.kill('SIGKILL');
        }
      }
    },
    60_000,
  );

  it('reconstructs GSSP Pages HTML as page plus app plus polyfill and lowPriority', () => {
    const buildManifest = {
      polyfillFiles: ['static/chunks/polyfills.js'],
      lowPriorityFiles: ['static/build/_buildManifest.js'],
      rootMainFiles: ['static/chunks/app-next-turbopack.js'],
      pages: {
        '/_app': ['static/chunks/pages/_app.js'],
        '/': ['static/chunks/pages/index.js'],
      },
    };
    expect([...eagerFilesFor(buildManifest, {}, '/')].sort()).toEqual([
      'static/build/_buildManifest.js',
      'static/chunks/pages/_app.js',
      'static/chunks/pages/index.js',
      'static/chunks/polyfills.js',
    ]);
  });

  it('adds Header loadable groups when GSSP page holds Default dynamicIds', () => {
    const reconstruct = new Set([
      'static/chunks/pages/_app.js',
      'static/chunks/pages/earn/all.js',
    ]);
    const pageLoadable = {
      11: { files: ['static/chunks/header-login.js'] },
      22: { files: ['static/chunks/header-wallet.js'] },
      99: { files: ['static/chunks/not-in-html.js'] },
    };
    const extra = gsspExtraEagerFiles(reconstruct, pageLoadable, {}, [11, 22]);

    expect([...extra].sort()).toEqual([
      'static/chunks/header-login.js',
      'static/chunks/header-wallet.js',
    ]);
  });

  it('adds a single page-unique loadable when GSSP is not a Default page', () => {
    const reconstruct = new Set([
      'static/chunks/pages/_app.js',
      'static/chunks/pages/index.js',
    ]);
    const pageLoadable = {
      1: { files: ['static/chunks/daybreak-landing.js'] },
      504036: { files: ['static/chunks/public-styles.js'] },
    };
    const appLoadable = {
      504036: { files: ['static/chunks/public-styles.js'] },
    };
    const extra = gsspExtraEagerFiles(
      reconstruct,
      pageLoadable,
      appLoadable,
      [11, 22],
    );

    expect([...extra]).toEqual(['static/chunks/daybreak-landing.js']);
  });

  it('counts Header loadable group on a GSSP Default route in CLI', () => {
    const extraLogin = "console.log('login');\n";
    const extraWallet = "console.log('wallet');\n";
    const root = writeTree({
      'budgets.json': budgets({ '/earn/all': {}, '/earn/404': {} }),
      '.next/build-manifest.json': manifest({
        '/_app': ['static/chunks/pages/_app.js'],
        '/earn/all': ['static/chunks/pages/earn/all.js'],
        '/earn/404': ['static/chunks/pages/earn/404.js'],
      }),
      '.next/static/chunks/runtime.js': tiny,
      '.next/static/chunks/pages/_app.js': tiny,
      '.next/static/chunks/pages/earn/all.js': tiny,
      '.next/static/chunks/pages/earn/404.js': tiny,
      '.next/static/chunks/header-login.js': extraLogin,
      '.next/static/chunks/header-wallet.js': extraWallet,
      '.next/server/pages/earn/404.html':
        '<script id="__NEXT_DATA__" type="application/json">' +
        '{"dynamicIds":[11,22]}' +
        '</script>' +
        '<script src="/_next/static/chunks/pages/_app.js"></script>' +
        '<script src="/_next/static/chunks/pages/earn/404.js"></script>' +
        '<script src="/_next/static/chunks/header-login.js"></script>' +
        '<script src="/_next/static/chunks/header-wallet.js"></script>',
      '.next/server/pages/earn/all/react-loadable-manifest.json': `${JSON.stringify(
        {
          11: { files: ['static/chunks/header-login.js'] },
          22: { files: ['static/chunks/header-wallet.js'] },
        },
      )}\n`,
    });
    const result = runCli(root, ['--mode', 'enforce']);
    const eager =
      gzipLen(tiny) +
      gzipLen(tiny) +
      gzipLen(extraLogin) +
      gzipLen(extraWallet);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('/earn/all\t');
    expect(result.stdout).toContain(`${eager}\t`);
    expect(result.stdout).toContain('\nOK\n');
  });

  it('counts Turbopack bootstrap otherChunks when Pages HTML is missing', () => {
    const extra = "console.log('dynamic');\n";
    const root = writeTree({
      'budgets.json': budgets({ '/': {} }),
      '.next/build-manifest.json': `${JSON.stringify({
        polyfillFiles: [],
        devFiles: [],
        lowPriorityFiles: ['static/development/_buildManifest.js'],
        rootMainFiles: ['static/chunks/runtime.js'],
        pages: {
          '/_app': ['static/chunks/pages/_app.js'],
          '/': ['static/chunks/pages/index.js'],
        },
        pagesChunkGroupBootstrapParams: {
          '/_app': { otherChunks: ['static/chunks/pages/_app.js'] },
          '/': { otherChunks: ['static/chunks/header-login.js'] },
        },
      })}\n`,
      '.next/static/chunks/runtime.js': tiny,
      '.next/static/chunks/pages/_app.js': tiny,
      '.next/static/chunks/pages/index.js': tiny,
      '.next/static/chunks/header-login.js': extra,
    });
    const result = runCli(root, ['--mode', 'enforce']);
    const eager = gzipLen(tiny) + gzipLen(tiny) + gzipLen(extra);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('/\t');
    expect(result.stdout).toContain(`${eager}\t`);
    expect(result.stdout).toContain('\nOK\n');
  });

  it('counts next/dynamic HTML script tags and skips preload hints in CLI', () => {
    const extra = "console.log('dynamic');\n";
    const root = writeTree({
      'budgets.json': budgets({ '/earn/signin': {} }),
      '.next/build-manifest.json': manifest({
        '/_app': ['static/chunks/pages/_app.js'],
        '/earn/signin': ['static/chunks/pages/earn/signin.js'],
      }),
      '.next/static/chunks/runtime.js': tiny,
      '.next/static/chunks/pages/_app.js': tiny,
      '.next/static/chunks/pages/earn/signin.js': tiny,
      '.next/static/chunks/header-login.js': extra,
      '.next/server/pages/earn/signin.html':
        '<script src="/_next/static/chunks/pages/_app.js"></script>' +
        '<script src="/_next/static/chunks/pages/earn/signin.js"></script>' +
        '<script src="/_next/static/chunks/header-login.js"></script>' +
        '<link rel="modulepreload" href="/_next/static/chunks/prefetch.js"/>',
      '.next/static/chunks/prefetch.js': tiny,
    });
    const result = runCli(root, ['--mode', 'enforce']);
    const eager = gzipLen(tiny) + gzipLen(tiny) + gzipLen(extra);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('/earn/signin\t');
    expect(result.stdout).toContain(`${eager}\t`);
    expect(result.stdout).toContain('\nOK\n');
  });

  it('counts rootMainFiles only for App Router routes', () => {
    const buildManifest = {
      polyfillFiles: [],
      lowPriorityFiles: [],
      rootMainFiles: ['static/chunks/app-next-turbopack.js'],
      pages: {
        '/_app': ['static/chunks/pages/_app.js'],
        '/': ['static/chunks/pages/index.js'],
      },
    };
    const appPages = { '/learn': ['static/chunks/app/learn.js'] };
    const pagesEager = eagerFilesFor(buildManifest, appPages, '/');
    const appEager = eagerFilesFor(buildManifest, appPages, '/learn');

    expect([...pagesEager].sort()).toEqual([
      'static/chunks/pages/_app.js',
      'static/chunks/pages/index.js',
    ]);
    expect([...appEager].sort()).toEqual([
      'static/chunks/app-next-turbopack.js',
      'static/chunks/app/learn.js',
    ]);
  });

  it('fails an exception whose route is missing from the build', () => {
    const root = writeTree({
      'budgets.json': budgets(
        { '/': {}, '/earn': {} },
        {
          exceptions: [
            {
              route: '/earn',
              eagerBytes: 300000,
              totalBytes: 600000,
              reason: 'Named a route the build does not emit.',
            },
          ],
        },
      ),
      '.next/build-manifest.json': manifest({
        '/_app': ['static/chunks/pages/_app.js'],
        '/': ['static/chunks/pages/index.js'],
      }),
      '.next/static/chunks/runtime.js': tiny,
      '.next/static/chunks/pages/_app.js': tiny,
      '.next/static/chunks/pages/index.js': tiny,
    });
    const result = runCli(root, ['--mode', 'report']);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('Unused exceptions:');
    expect(result.stdout).toContain('/earn');
  });
});
