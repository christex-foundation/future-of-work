// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);
const script = path.join(repoRoot, 'scripts/csp-hashes.mjs');

const run = (root: string, extra: readonly string[] = []) => {
  const result = spawnSync(
    process.execPath,
    [
      '--experimental-strip-types',
      '--no-warnings',
      script,
      '--root',
      root,
      ...extra,
    ],
    {
      encoding: 'utf8',
      cwd: repoRoot,
      env: { ...process.env, NODE_NO_WARNINGS: '1' },
    },
  );
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
};

const fixtureRoot = (): string => {
  const dir = mkdtempSync(path.join(tmpdir(), 'csp-hashes-'));
  mkdirSync(path.join(dir, '.next/server/pages'), { recursive: true });
  writeFileSync(
    path.join(dir, '.next/server/pages/signin.html'),
    '<html><script>TURBOPACK.push({ok:true})</script><script id="__NEXT_DATA__" type="application/json">{}</script><script type="application/ld+json">{}</script></html>\n',
  );
  writeFileSync(
    path.join(dir, '.next/build-manifest.json'),
    JSON.stringify({
      pages: { '/_app': [], '/earn/signin': [] },
      pagesChunkGroupBootstrapParams: {
        '/_app': {
          otherChunks: ['static/chunks/app.js'],
          runtimeModuleIds: [1],
        },
        '/earn/signin': {
          otherChunks: ['static/chunks/signin.js'],
          runtimeModuleIds: [2],
        },
      },
      chunkLoadingGlobal: 'TURBOPACK',
    }),
  );
  return dir;
};

const CSP_BUNDLE_ENTRY = '.next/server/csp-manifest.json';

const writeVcConfig = (
  dir: string,
  funcRel: string,
  config: Record<string, unknown>,
): void => {
  const funcDir = path.join(dir, '.next/output/functions', funcRel);
  mkdirSync(funcDir, { recursive: true });
  writeFileSync(
    path.join(funcDir, '.vc-config.json'),
    `${JSON.stringify(config, null, 2)}\n`,
  );
};

const isStringRecord = (value: unknown): value is Record<string, string> => {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  return Object.values(value).every((item) => typeof item === 'string');
};

const filePathMap = (dir: string, funcRel: string): Record<string, string> => {
  const parsed: unknown = JSON.parse(
    readFileSync(
      path.join(dir, '.next/output/functions', funcRel, '.vc-config.json'),
      'utf8',
    ),
  );
  if (
    parsed === null ||
    typeof parsed !== 'object' ||
    !('filePathMap' in parsed) ||
    !isStringRecord(parsed.filePathMap)
  ) {
    return {};
  }
  return parsed.filePathMap;
};

const pageFuncConfig = (): Record<string, unknown> => ({
  handler: '___next_launcher.cjs',
  launcherType: 'Nodejs',
  filePathMap: {
    '.next/server/pages/index.js': '.next/server/pages/index.js',
  },
});

const proxyFuncConfig = (): Record<string, unknown> => ({
  handler: '___next_launcher.cjs',
  launcherType: 'Nodejs',
  useWebApi: true,
  filePathMap: {
    '.next/server/middleware.js': '.next/server/middleware.js',
  },
});

describe('csp-hashes', () => {
  it('writes hashes and rejects an unhashed executable inline on --check', () => {
    const dir = fixtureRoot();
    const written = run(dir);
    expect({ status: written.status, stderr: written.stderr }).toEqual({
      status: 0,
      stderr: '',
    });
    expect(written.stdout).toMatch(/^csp-hashes \d+\n$/);

    writeFileSync(
      path.join(dir, '.next/server/pages/evil.html'),
      '<html><script>alert(1)</script></html>\n',
    );
    const checked = run(dir, ['--check']);
    expect(checked.status).toBe(1);
    expect(checked.stderr).toContain('unhashed');
  });

  it('fails --check when the manifest is missing', () => {
    const dir = fixtureRoot();
    const checked = run(dir, ['--check']);
    expect(checked.status).toBe(1);
    expect(checked.stderr).toContain('csp-manifest missing');
  });

  it('skips Vercel proxy bundling when .next/output is absent', () => {
    const dir = fixtureRoot();
    const written = run(dir);
    expect({ status: written.status, stderr: written.stderr }).toEqual({
      status: 0,
      stderr: '',
    });
    expect(written.stdout).not.toContain('proxy-bundle');
    const checked = run(dir, ['--check']);
    expect({ status: checked.status, stderr: checked.stderr }).toEqual({
      status: 0,
      stderr: '',
    });
  });

  it('adds the hash manifest to the proxy function filePathMap', () => {
    const dir = fixtureRoot();
    writeVcConfig(dir, 'index.func', pageFuncConfig());
    writeVcConfig(dir, 'custom.func', proxyFuncConfig());
    const written = run(dir);
    expect({ status: written.status, stderr: written.stderr }).toEqual({
      status: 0,
      stderr: '',
    });
    expect(written.stdout).toContain(
      'csp-hashes proxy-bundle .next/output/functions/custom.func',
    );
    expect(filePathMap(dir, 'custom.func')[CSP_BUNDLE_ENTRY]).toBe(
      CSP_BUNDLE_ENTRY,
    );
    expect(filePathMap(dir, 'index.func')[CSP_BUNDLE_ENTRY]).toBeUndefined();

    const again = run(dir);
    expect(again.status).toBe(0);
    expect(filePathMap(dir, 'custom.func')[CSP_BUNDLE_ENTRY]).toBe(
      CSP_BUNDLE_ENTRY,
    );
  });

  it('fails when .next/output exists but the proxy function is missing', () => {
    const dir = fixtureRoot();
    writeVcConfig(dir, 'index.func', pageFuncConfig());
    const written = run(dir);
    expect(written.status).toBe(1);
    expect(written.stderr).toContain('proxy function missing');
  });

  it('fails --check when the proxy filePathMap omits the manifest', () => {
    const dir = fixtureRoot();
    writeVcConfig(dir, '_middleware.func', proxyFuncConfig());
    expect(run(dir).status).toBe(0);
    writeVcConfig(dir, '_middleware.func', proxyFuncConfig());
    const checked = run(dir, ['--check']);
    expect(checked.status).toBe(1);
    expect(checked.stderr).toContain(
      'unmapped .next/output/functions/_middleware.func/.vc-config.json',
    );
  });
});
