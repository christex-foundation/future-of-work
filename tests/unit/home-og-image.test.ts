// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { DEFAULT_OG_IMAGE } from '@/constants/ASSET_URL';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);

describe('home share image public id', () => {
  it('[AC:G9] DEFAULT_OG_IMAGE is the kept og/og.png asset', () => {
    expect(DEFAULT_OG_IMAGE.endsWith('/og/og.png')).toBe(true);
    expect(DEFAULT_OG_IMAGE).not.toContain('/st/og/');
  });

  it('[AC:G9] the home page uses DEFAULT_OG_IMAGE, not a missing st/og public id', () => {
    const src = readFileSync(
      path.join(repoRoot, 'src/pages/index.tsx'),
      'utf8',
    );
    expect(src.includes('DEFAULT_OG_IMAGE')).toBe(true);
    expect(src.includes('og-home.png')).toBe(false);
    expect(src.includes('/st/og/')).toBe(false);
  });

  it('[AC:G9] Meta defaults to DEFAULT_OG_IMAGE, not a missing st/og public id', () => {
    const src = readFileSync(
      path.join(repoRoot, 'src/layouts/Meta.tsx'),
      'utf8',
    );
    expect(src.includes('DEFAULT_OG_IMAGE')).toBe(true);
    expect(src.includes('ogShareImageUrl')).toBe(true);
    expect(src.includes('og-home.png')).toBe(false);
    expect(src.includes('/st/og/')).toBe(false);
  });
});
