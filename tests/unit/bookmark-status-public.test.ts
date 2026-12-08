// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
});

const state = vi.hoisted(() => ({
  session: {
    status: 401,
    error: 'Unauthorized' as string | null,
    data: null as { userId: string; privyDid: string } | null,
  },
  rows: [
    { bountyId: 'listing-1', userId: 'owner-1' },
    { bountyId: 'listing-1', userId: 'owner-2' },
  ],
}));

vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
}));

vi.mock('@/features/auth/utils/getUserSession', () => ({
  getUserSession: async () => state.session,
}));

vi.mock('@/prisma', () => ({
  prisma: {
    subscribeBounty: {
      findMany: async () => state.rows,
    },
  },
}));

vi.mock('@/lib/server/log', () => ({
  default: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

import { GET } from '@/app/api/listings/bookmark/status/route';
import { isPublicRoute } from '@/lib/server/public-routes';

describe('GET /api/listings/bookmark/status', () => {
  it('is on the public-route list', () => {
    expect(isPublicRoute('/api/listings/bookmark/status')).toBe(true);
  });

  beforeEach(() => {
    state.session = {
      status: 401,
      error: 'Unauthorized',
      data: null,
    };
  });

  it('returns 200 without a session and blanks other users ids', async () => {
    const response = await GET(
      new NextRequest(
        'http://localhost/api/listings/bookmark/status?listingId=listing-1',
      ),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual([
      { bountyId: 'listing-1', userId: '' },
      { bountyId: 'listing-1', userId: '' },
    ]);
  });
});
