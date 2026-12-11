// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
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
  writeFileSync(
    path.join(dir, '.next/server/middleware.js.nft.json'),
    `${JSON.stringify({ version: 1, files: ['middleware.js'] }, null, 2)}\n`,
  );
  writeFileSync(
    path.join(dir, '.next/server/proxy.js.nft.json'),
    `${JSON.stringify({ version: 1, files: ['proxy.js'] }, null, 2)}\n`,
  );
  writeFileSync(
    path.join(dir, '.next/server/pages/index.js.nft.json'),
    `${JSON.stringify({ version: 1, files: ['index.js'] }, null, 2)}\n`,
  );
  return dir;
};

const nftFiles = (dir: string, name: string): readonly string[] => {
  const parsed: unknown = JSON.parse(
    readFileSync(path.join(dir, '.next/server', name), 'utf8'),
  );
  if (
    parsed === null ||
    typeof parsed !== 'object' ||
    !('files' in parsed) ||
    !Array.isArray((parsed as { files: unknown }).files)
  ) {
    return [];
  }
  return (parsed as { files: unknown[] }).files.filter(
    (item): item is string => typeof item === 'string',
  );
};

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

  it('appends csp-manifest.json to proxy nft files once', () => {
    const dir = fixtureRoot();
    const written = run(dir);
    expect({ status: written.status, stderr: written.stderr }).toEqual({
      status: 0,
      stderr: '',
    });
    expect(nftFiles(dir, 'middleware.js.nft.json')).toContain(
      'csp-manifest.json',
    );
    expect(nftFiles(dir, 'proxy.js.nft.json')).toContain('csp-manifest.json');
    expect(nftFiles(dir, path.join('pages', 'index.js.nft.json'))).toEqual([
      'index.js',
    ]);

    const again = run(dir);
    expect(again.status).toBe(0);
    expect(
      nftFiles(dir, 'middleware.js.nft.json').filter(
        (file) => file === 'csp-manifest.json',
      ),
    ).toHaveLength(1);
  });

  it('fails --check when a proxy nft file omits the manifest', () => {
    const dir = fixtureRoot();
    expect(run(dir).status).toBe(0);
    writeFileSync(
      path.join(dir, '.next/server/middleware.js.nft.json'),
      `${JSON.stringify({ version: 1, files: ['middleware.js'] }, null, 2)}\n`,
    );
    const checked = run(dir, ['--check']);
    expect(checked.status).toBe(1);
    expect(checked.stderr).toContain(
      'untraced .next/server/middleware.js.nft.json',
    );
  });

  it('fails --check when the proxy nft file is missing', () => {
    const dir = fixtureRoot();
    expect(run(dir).status).toBe(0);
    unlinkSync(path.join(dir, '.next/server/middleware.js.nft.json'));
    unlinkSync(path.join(dir, '.next/server/proxy.js.nft.json'));
    const checked = run(dir, ['--check']);
    expect(checked.status).toBe(1);
    expect(checked.stderr).toContain('proxy nft missing');
  });
});
