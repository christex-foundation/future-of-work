// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
});

const state = vi.hoisted(() => ({
  isPro: true,
  throwFindMany: false,
}));

vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
}));

vi.mock('@/features/auth/utils/getUserSession', () => ({
  getUserSession: async () => ({
    status: 200,
    error: null,
    data: { userId: 'user-1', privyDid: 'did:test' },
  }),
}));

vi.mock('@/prisma', () => ({
  prisma: {
    user: {
      findUnique: async () => ({ isPro: state.isPro }),
    },
    proPerks: {
      findMany: async () => {
        if (state.throwFindMany) {
          throw new Error('perks failed');
        }
        return [
          {
            id: 1,
            header: 'Perk',
            description: 'A perk',
            cta: 'Open',
            logo: null,
            ctaLink: 'https://example.invalid/perk',
          },
        ];
      },
    },
  },
}));

vi.mock('@/lib/server/log', () => ({
  default: {
    info: vi.fn(),
    error: vi.fn(),
  },
}));

import { GET } from '@/app/api/pro/perks/route';
import { isPublicRoute } from '@/lib/server/public-routes';

describe('GET /api/pro/perks cache', () => {
  it('is on the public-route list', () => {
    expect(isPublicRoute('/api/pro/perks')).toBe(true);
  });

  beforeEach(() => {
    state.isPro = true;
    state.throwFindMany = false;
  });

  it('sends private, no-store on the isPro success response', async () => {
    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    await expect(response.json()).resolves.toEqual({
      perks: [
        {
          id: 1,
          header: 'Perk',
          description: 'A perk',
          cta: 'Open',
          logo: null,
          ctaLink: 'https://example.invalid/perk',
        },
      ],
    });
  });

  it('sends private, no-store on a 500 response', async () => {
    state.throwFindMany = true;

    const response = await GET();

    expect(response.status).toBe(500);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
  });
});
