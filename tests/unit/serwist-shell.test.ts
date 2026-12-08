// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);

const read = (rel: string): string =>
  readFileSync(path.join(repoRoot, rel), 'utf8');

describe('Serwist R0 shell', () => {
  it('[AC:P14] next-pwa is gone and Serwist plus idb-keyval are in package.json', () => {
    const pkg = JSON.parse(read('package.json')) as {
      readonly dependencies?: Readonly<Record<string, string>>;
      readonly devDependencies?: Readonly<Record<string, string>>;
    };
    const names = {
      ...pkg.dependencies,
      ...pkg.devDependencies,
    };
    expect(names['next-pwa']).toBeUndefined();
    expect(names['@serwist/next'] ?? names.serwist).toBeDefined();
    expect(names['idb-keyval']).toBeDefined();
    expect(read('next.config.ts')).not.toMatch(/next-pwa/);
  });

  it('[AC:P14][AC:OFL-01b] the production build writes public/sw.js after next build', () => {
    const pkg = JSON.parse(read('package.json')) as {
      readonly scripts?: Readonly<Record<string, string>>;
    };
    expect(pkg.scripts?.build ?? '').toContain(
      'serwist build serwist.config.mjs',
    );
    expect(read('serwist.config.mjs')).toContain("swDest: 'public/sw.js'");
  });
});
