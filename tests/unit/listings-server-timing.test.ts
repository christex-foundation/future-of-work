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
}));

vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
}));

vi.mock('@/features/auth/utils/getUserSession', () => ({
  getUserSession: async () => state.session,
}));

vi.mock('@/features/listings/utils/query-builder', () => ({
  buildListingQuery: async () => ({ where: {}, orderBy: {}, take: 10 }),
}));

vi.mock('@/prisma', () => ({
  prisma: {
    user: {
      findUnique: async () => null,
    },
    bounties: {
      findMany: async () => [],
    },
  },
}));

vi.mock('@/lib/server/log', () => ({
  default: {
    error: vi.fn(),
  },
}));

import { GET } from '@/app/api/listings/route';

describe('GET /api/listings', () => {
  beforeEach(() => {
    state.session = {
      status: 401,
      error: 'Unauthorized',
      data: null,
    };
  });

  it('[AC:P15] sends Server-Timing total;dur=<ms>', async () => {
    const response = await GET(
      new NextRequest('http://localhost/api/listings'),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('Server-Timing')).toMatch(
      /^total;dur=\d+(\.\d+)?$/,
    );
  });
});
