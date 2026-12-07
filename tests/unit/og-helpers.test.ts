// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { describe, expect, it } from 'vitest';

import { loadOgFont } from '@/utils/ogHelpers';

describe('loadOgFont', () => {
  it('reads a self-hosted Inter woff2 for the requested weight', async () => {
    const data = await loadOgFont('Inter:wght@600', 'Hello');
    const magic = Buffer.from(data.slice(0, 4)).toString('ascii');
    expect(magic).toBe('wOF2');
    expect(data.byteLength).toBeGreaterThan(1000);
  });
});
