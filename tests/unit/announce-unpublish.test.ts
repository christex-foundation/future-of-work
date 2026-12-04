import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  updateMany: vi.fn(),
  unpublish: vi.fn(),
}));

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.VERCEL;
});

vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
}));

vi.mock('@vercel/functions', () => ({
  waitUntil: (task: Promise<unknown>) => task,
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
  validateSession: async () => ({
    session: { userId: 'user-1', userSponsorId: 'sponsor-1' },
  }),
}));

vi.mock('@/features/emails/utils/queueEmail', () => ({
  queueEmail: async () => undefined,
}));

vi.mock('@/features/credits/utils/allocateCredits', () => ({
  addReferralInviterWinBonus: async () => undefined,
  addWinBonusCredit: async () => undefined,
  awardReferralFirstSubmissionBonusesForListing: async () => undefined,
  refundCredits: async () => undefined,
}));

vi.mock('axios', () => ({
  default: { post: vi.fn(), get: vi.fn(), create: vi.fn() },
}));

const listing = {
  id: 'listing-1',
  sponsorId: 'sponsor-1',
  isWinnersAnnounced: false,
  isActive: true,
  isPublished: true,
  isArchived: false,
  status: 'OPEN',
  rewards: {},
  maxBonusSpots: 0,
  rewardAmount: 0,
  usdValue: 0,
  deadline: new Date('2020-01-01T00:00:00.000Z'),
  token: null,
  type: 'bounty',
  isFndnPaying: false,
  sponsor: { id: 'sponsor-1' },
};

vi.mock('@/prisma', () => ({
  prisma: {
    bounties: {
      findUnique: async () => listing,
      updateMany: mocks.updateMany,
      update: mocks.unpublish,
    },
    submission: {
      findMany: async () => [],
      count: async () => 0,
      updateMany: async () => ({ count: 0 }),
    },
    user: {
      findMany: async () => [],
    },
    comment: {
      create: async () => ({ id: 'comment-1' }),
    },
  },
}));

import axios from 'axios';

import { POST as announce } from '@/app/api/sponsor-dashboard/listing/[id]/announce/route';
import { POST as unpublish } from '@/app/api/sponsor-dashboard/listing/[id]/unpublish/route';

describe('announce and unpublish', () => {
  beforeEach(() => {
    mocks.updateMany.mockReset();
    mocks.unpublish.mockReset();
    mocks.updateMany.mockResolvedValue({ count: 1 });
    mocks.unpublish.mockResolvedValue({ id: 'listing-1', isPublished: false });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response());
  });

  it('announces winners without an outside call', async () => {
    const response = await announce(
      new NextRequest('http://localhost/api/announce', { method: 'POST' }),
      { params: Promise.resolve({ id: 'listing-1' }) },
    );
    expect(response.status).toBe(200);
    expect(axios.post).not.toHaveBeenCalled();
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('unpublishes a listing without an outside call', async () => {
    const response = await unpublish(new Request('http://localhost/api'), {
      params: Promise.resolve({ id: 'listing-1' }),
    });
    expect(response.status).toBe(200);
    expect(axios.post).not.toHaveBeenCalled();
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});
