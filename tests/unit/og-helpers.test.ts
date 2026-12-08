// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { loadOgFont } from '@/utils/ogHelpers';

describe('loadOgFont', () => {
  it('reads a self-hosted Inter woff2 for the requested weight', async () => {
    const data = await loadOgFont('Inter:wght@600', 'Hello');
    const magic = Buffer.from(data.slice(0, 4)).toString('ascii');
    expect(magic).toBe('wOF2');
    expect(data.byteLength).toBeGreaterThan(1000);
  });

  it('[AC:J12] loads Inter when process.cwd has no public/fonts', async () => {
    const tmp = mkdtempSync(path.join(tmpdir(), 'og-font-'));
    const previous = process.cwd();
    try {
      process.chdir(tmp);
      const data = await loadOgFont('Inter:wght@500', 'Hello');
      const magic = Buffer.from(data.slice(0, 4)).toString('ascii');
      expect(magic).toBe('wOF2');
    } finally {
      process.chdir(previous);
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
