import { spawnSync } from 'node:child_process';
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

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

  it('fails a forbidden module in public eager chunks in enforce', () => {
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

    expect(report.status).toBe(0);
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
});
