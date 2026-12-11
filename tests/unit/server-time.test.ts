// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/server/log', () => ({
  default: {
    error: vi.fn(),
  },
}));

import { GET } from '@/app/api/server-time/route';

describe('GET /api/server-time', () => {
  beforeEach(() => {
    vi.stubEnv('IS_LOCAL', 'false');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('[AC:P15] sends Server-Timing total;dur=<ms>', async () => {
    const response = await GET(
      new NextRequest('http://localhost/api/server-time'),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('Server-Timing')).toMatch(
      /^total;dur=\d+(\.\d+)?$/,
    );
  });
});
