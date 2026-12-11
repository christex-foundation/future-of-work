// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..',
);

const RETRY_OPT_IN = /\bretries?\s*:\s*(?:[1-9]\d*|true)\b/;
const TEST_FILE = /\.(?:test|spec)\.tsx?$/;

const walkTests = (dir: string, out: string[]): void => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkTests(abs, out);
      continue;
    }
    if (TEST_FILE.test(entry.name)) {
      out.push(abs);
    }
  }
};

describe('unit-test determinism', () => {
  it('locks Vitest retry at 0', () => {
    const unit = readFileSync(path.join(repoRoot, 'vitest.config.ts'), 'utf8');
    const db = readFileSync(path.join(repoRoot, 'vitest.db.config.ts'), 'utf8');
    expect(unit.includes('retry: 0')).toBe(true);
    expect(db.includes('retry: 0')).toBe(true);
  });

  it('locks Playwright retries at 0', () => {
    const text = readFileSync(
      path.join(repoRoot, 'playwright.config.ts'),
      'utf8',
    );
    expect(text.includes('retries: 0')).toBe(true);
  });

  it('does not let a test file opt into retries', () => {
    const files: string[] = [];
    walkTests(path.join(repoRoot, 'src'), files);
    walkTests(path.join(repoRoot, 'tests'), files);
    const hits: string[] = [];
    for (const abs of files) {
      const text = readFileSync(abs, 'utf8');
      if (RETRY_OPT_IN.test(text)) hits.push(path.relative(repoRoot, abs));
    }
    expect(hits).toEqual([]);
  });

  it('rejects unexpected outbound fetch', async () => {
    await expect(fetch('https://example.invalid/')).rejects.toThrow(
      /unexpected outbound fetch/,
    );
  });

  it('still allows loopback fetch', async () => {
    try {
      await fetch('https://127.0.0.1:1/', { signal: AbortSignal.abort() });
    } catch (error) {
      expect(String(error)).not.toMatch(/unexpected outbound fetch/);
    }
  });
});
