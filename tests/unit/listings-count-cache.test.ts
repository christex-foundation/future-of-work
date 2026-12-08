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
  throwSession: false,
}));

vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
}));

vi.mock('@/features/auth/utils/getUserSession', () => ({
  getUserSession: async () => {
    if (state.throwSession) {
      throw new Error('session failed');
    }
    return state.session;
  },
}));

vi.mock('@/features/listings/utils/query-builder', () => ({
  buildListingQuery: async () => ({ where: {} }),
}));

vi.mock('@/prisma', () => ({
  prisma: {
    user: {
      findUnique: async () => ({
        id: 'user-1',
        isTalentFilled: true,
        location: null,
        skills: null,
      }),
    },
    bounties: {
      count: async () => 2,
    },
  },
}));

vi.mock('@/lib/server/log', () => ({
  default: {
    info: vi.fn(),
    error: vi.fn(),
  },
}));

import { GET } from '@/app/api/listings/count/route';
import { isPublicRoute } from '@/lib/server/public-routes';

const PERSONAL = 'private, no-store';

describe('GET /api/listings/count cache', () => {
  it('is on the public-route list', () => {
    expect(isPublicRoute('/api/listings/count')).toBe(true);
  });

  beforeEach(() => {
    state.throwSession = false;
    state.session = {
      status: 401,
      error: 'Unauthorized',
      data: null,
    };
  });

  it('sends private, no-store on the bookmarks short-circuit', async () => {
    const response = await GET(
      new NextRequest('http://localhost/api/listings/count?context=bookmarks'),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe(PERSONAL);
  });

  it('sends private, no-store on the personalized count response', async () => {
    state.session = {
      status: 200,
      error: null,
      data: { userId: 'user-1', privyDid: 'did:test' },
    };

    const response = await GET(
      new NextRequest('http://localhost/api/listings/count'),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe(PERSONAL);
  });

  it('sends private, no-store on a 403 blocked response', async () => {
    state.session = {
      status: 403,
      error: 'User is blocked',
      data: null,
    };

    const response = await GET(
      new NextRequest('http://localhost/api/listings/count'),
    );

    expect(response.status).toBe(403);
    expect(response.headers.get('Cache-Control')).toBe(PERSONAL);
  });

  it('sends private, no-store on a 400 validation response', async () => {
    const response = await GET(
      new NextRequest('http://localhost/api/listings/count?order=nope'),
    );

    expect(response.status).toBe(400);
    expect(response.headers.get('Cache-Control')).toBe(PERSONAL);
  });

  it('sends private, no-store on a 500 response', async () => {
    state.throwSession = true;

    const response = await GET(
      new NextRequest('http://localhost/api/listings/count'),
    );

    expect(response.status).toBe(500);
    expect(response.headers.get('Cache-Control')).toBe(PERSONAL);
  });
});
