import { NextRequest } from 'next/server';
import { describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.VERCEL;
});

const mocks = vi.hoisted(() => ({
  updateMany: vi.fn(async () => ({ count: 0 })),
}));

vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ getAll: () => [] }),
}));

vi.mock('@/features/auth/utils/getSponsorSession', () => ({
  getSponsorSession: async () => ({
    error: null,
    status: 200,
    data: {
      userId: 'user-1',
      userSponsorId: 'sponsor-1',
      role: 'ADMIN',
    },
  }),
}));

vi.mock('@/features/emails/utils/queueEmail', () => ({
  queueEmail: async () => undefined,
}));

vi.mock('@/prisma', () => ({
  prisma: {
    bounties: {
      findUnique: async () => ({
        id: 'listing-1',
        sponsorId: 'sponsor-1',
        isWinnersAnnounced: false,
        isActive: true,
        isPublished: true,
        rewards: {},
        maxBonusSpots: 0,
        rewardAmount: 0,
        usdValue: 0,
        deadline: new Date('2020-01-01T00:00:00.000Z'),
        token: null,
        type: 'bounty',
        sponsor: { id: 'sponsor-1' },
      }),
      updateMany: mocks.updateMany,
    },
    submission: {
      findMany: async () => [],
      count: async () => 0,
    },
  },
}));

import { POST } from '@/app/api/sponsor-dashboard/listing/[id]/announce/route';

describe('announce winners compare-and-set', () => {
  it('returns 409 when the conditional update matches 0 rows', async () => {
    const response = await POST(
      new NextRequest('http://localhost/api/announce', { method: 'POST' }),
      { params: Promise.resolve({ id: 'listing-1' }) },
    );

    expect(mocks.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'listing-1', isWinnersAnnounced: false },
      }),
    );
    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toEqual({
      error: 'Winners already announced for bounty with id=listing-1.',
    });
  });
});
