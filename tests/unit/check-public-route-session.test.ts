// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);
const script = path.join(repoRoot, 'scripts/check-public-route-session.mjs');

interface CliResult {
  readonly status: number;
  readonly stdout: string;
}

interface InventoryRoute {
  readonly path: string;
  readonly file: string;
  readonly auth: string;
}

interface FixtureOptions {
  readonly routes: readonly InventoryRoute[];
  readonly files?: Readonly<Record<string, string>>;
  readonly inventoryBody?: string;
  readonly skipInventory?: boolean;
}

const temps: string[] = [];

afterEach(() => {
  for (const dir of temps.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

const runCli = (args: readonly string[]): CliResult => {
  const result = spawnSync(process.execPath, [script, ...args], {
    encoding: 'utf8',
  });
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? '',
  };
};

const writeFixture = (options: FixtureOptions): string => {
  const dir = mkdtempSync(path.join(tmpdir(), 'public-route-session-'));
  temps.push(dir);
  if (!options.skipInventory) {
    const inventoryPath = path.join(
      dir,
      'docs/architecture/route-inventory.json',
    );
    mkdirSync(path.dirname(inventoryPath), { recursive: true });
    writeFileSync(
      inventoryPath,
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

describe('check-public-route-session', () => {
  it('fails when a public route imports a session helper', () => {
    const file = 'src/app/api/open/route.ts';
    const dir = writeFixture({
      routes: [{ path: '/api/open', file, auth: 'public' }],
      files: {
        [file]:
          "import { getUserSession } from '@/features/auth/utils/getUserSession';\nexport function GET() {}\n",
      },
    });
    const result = runCli(['--root', dir]);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain(
      'public route /api/open imports session helper @/features/auth/utils/getUserSession (src/app/api/open/route.ts)',
    );
  });

  it('accepts a public route that imports getPrivyToken', () => {
    const file = 'src/app/api/open/route.ts';
    const dir = writeFixture({
      routes: [{ path: '/api/open', file, auth: 'public' }],
      files: {
        [file]:
          "import { getPrivyToken } from '@/features/auth/utils/getPrivyToken';\nexport function GET() {}\n",
      },
    });
    const result = runCli(['--root', dir]);

    expect(result.status).toBe(0);
    expect(result.stdout).toBe('OK\n');
  });

  it('accepts an allowlisted public route that imports getUserSession', () => {
    const file = 'src/app/api/listings/route.ts';
    const dir = writeFixture({
      routes: [{ path: '/api/listings', file, auth: 'public' }],
      files: {
        [file]:
          "import { getUserSession } from '@/features/auth/utils/getUserSession';\n",
      },
    });
    const result = runCli(['--root', dir]);

    expect(result.status).toBe(0);
    expect(result.stdout).toBe('OK\n');
  });

  it('fails when an allowlisted public route imports withAuth', () => {
    const file = 'src/app/api/listings/route.ts';
    const dir = writeFixture({
      routes: [{ path: '/api/listings', file, auth: 'public' }],
      files: {
        [file]: "import { withAuth } from '@/features/auth/utils/withAuth';\n",
      },
    });
    const result = runCli(['--root', dir]);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain(
      'public route /api/listings imports session helper @/features/auth/utils/withAuth (src/app/api/listings/route.ts)',
    );
  });

  it('fails when a public route dynamically imports getUserSession', () => {
    const file = 'src/app/api/open/route.ts';
    const dir = writeFixture({
      routes: [{ path: '/api/open', file, auth: 'public' }],
      files: {
        [file]:
          "const { getUserSession } = await import('@/features/auth/utils/getUserSession');\n",
      },
    });
    const result = runCli(['--root', dir]);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain(
      'public route /api/open imports session helper @/features/auth/utils/getUserSession (src/app/api/open/route.ts)',
    );
  });

  it('fails when a public route imports getUserSession via a relative path', () => {
    const file = 'src/app/api/open/route.ts';
    const dir = writeFixture({
      routes: [{ path: '/api/open', file, auth: 'public' }],
      files: {
        [file]:
          "import { getUserSession } from '../../../features/auth/utils/getUserSession';\nexport function GET() {}\n",
      },
    });
    const result = runCli(['--root', dir]);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain(
      'public route /api/open imports session helper ../../../features/auth/utils/getUserSession (src/app/api/open/route.ts)',
    );
  });

  it('fails when the inventory is missing', () => {
    const dir = writeFixture({
      routes: [],
      skipInventory: true,
    });
    const result = runCli(['--root', dir]);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('route-inventory.json missing');
  });

  it('fails when the inventory is not JSON', () => {
    const dir = writeFixture({
      routes: [],
      inventoryBody: '{',
    });
    const result = runCli(['--root', dir]);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('route inventory is not JSON');
  });

  it('accepts the repo inventory', () => {
    const result = runCli(['--root', repoRoot]);

    expect(result.status).toBe(0);
    expect(result.stdout).toBe('OK\n');
  });
});
