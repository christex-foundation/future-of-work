// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { loadOgFont, ogMissingListingResponse } from '@/utils/ogHelpers';

describe('loadOgFont', () => {
  it('[AC:J12] reads a self-hosted Inter woff (not woff2) for Satori', async () => {
    const data = await loadOgFont('Inter:wght@600', 'Hello');
    const magic = Buffer.from(data.slice(0, 4)).toString('ascii');
    expect(magic).toBe('wOFF');
    expect(magic).not.toBe('wOF2');
    expect(data.byteLength).toBeGreaterThan(1000);
  });

  it('[AC:J12] loads Inter when process.cwd has no public/fonts', async () => {
    const tmp = mkdtempSync(path.join(tmpdir(), 'og-font-'));
    const previous = process.cwd();
    try {
      process.chdir(tmp);
      const data = await loadOgFont('Inter:wght@500', 'Hello');
      const magic = Buffer.from(data.slice(0, 4)).toString('ascii');
      expect(magic).toBe('wOFF');
    } finally {
      process.chdir(previous);
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('ogMissingListingResponse', () => {
  it('[AC:I274-2] returns one 404 no-store body for missing listings', async () => {
    const response = ogMissingListingResponse();
    expect(response.status).toBe(404);
    expect(response.headers.get('cache-control')).toMatch(/no-store/i);
    expect(response.headers.get('cache-control')).not.toMatch(/public/i);
    const body = Buffer.from(await response.arrayBuffer());
    expect(body.length).toBe(0);
  });
});
