// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const background = vi.hoisted(() => ({
  pending: Promise.resolve() as Promise<unknown>,
}));

interface QueueEmailArgs {
  readonly type: string;
  readonly id: string;
  readonly userId: string | undefined;
  readonly triggeredBy: string;
}

const mocks = vi.hoisted(() => ({
  updateMany: vi.fn(async () => ({ count: 1 })),
  queueEmail: vi.fn(
    async (_args: QueueEmailArgs): Promise<void> => undefined,
  ),
}));

const state = vi.hoisted(() => ({
  isWinnersAnnounced: false,
  winners: [
    {
      id: 'sub-a',
      userId: 'winner-a',
      isWinner: true,
      winnerPosition: 1,
      isActive: true,
      isArchived: false,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      label: 'Reviewed' as const,
      user: { id: 'winner-a', username: 'alice' },
    },
    {
      id: 'sub-b',
      userId: 'winner-b',
      isWinner: true,
      winnerPosition: 2,
      isActive: true,
      isArchived: false,
      createdAt: new Date('2026-01-02T00:00:00.000Z'),
      label: 'Reviewed' as const,
      user: { id: 'winner-b', username: 'bob' },
    },
  ],
  isFndnPaying: false,
  listingType: 'bounty' as 'bounty' | 'project',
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
  cookies: async () => ({ getAll: () => [] }),
}));

vi.mock('@vercel/functions', () => ({
  waitUntil: (task: Promise<unknown>) => {
    background.pending = Promise.resolve(task);
  },
}));

vi.mock('@/features/auth/utils/getSponsorSession', () => ({
  getSponsorSession: async () => ({
    error: null,
    status: 200,
    data: {
      userId: 'sponsor-user',
      userSponsorId: 'sponsor-1',
      role: 'ADMIN',
    },
  }),
}));

vi.mock('@/features/emails/utils/queueEmail', () => ({
  queueEmail: mocks.queueEmail,
}));

vi.mock('@/features/credits/utils/allocateCredits', () => ({
  addReferralInviterWinBonus: async () => undefined,
  addWinBonusCredit: async () => undefined,
  awardReferralFirstSubmissionBonusesForListing: async () => undefined,
}));

interface ListingFixture {
  readonly id: string;
  readonly sponsorId: string;
  readonly isWinnersAnnounced: boolean;
  readonly isActive: boolean;
  readonly isPublished: boolean;
  readonly rewards: { readonly 1: number; readonly 2: number };
  readonly maxBonusSpots: number;
  readonly rewardAmount: number;
  readonly usdValue: number;
  readonly deadline: Date;
  readonly token: null;
  readonly type: 'bounty' | 'project';
  readonly isFndnPaying: boolean;
  readonly sponsor: { readonly id: string };
}

function listing(): ListingFixture {
  return {
    id: 'listing-1',
    sponsorId: 'sponsor-1',
    isWinnersAnnounced: state.isWinnersAnnounced,
    isActive: true,
    isPublished: true,
    rewards: { 1: 100, 2: 50 },
    maxBonusSpots: 0,
    rewardAmount: 150,
    usdValue: 150,
    deadline: new Date('2020-01-01T00:00:00.000Z'),
    token: null,
    type: state.listingType,
    isFndnPaying: state.isFndnPaying,
    sponsor: { id: 'sponsor-1' },
  };
}

vi.mock('@/prisma', () => ({
  prisma: {
    bounties: {
      findUnique: async () => listing(),
      updateMany: mocks.updateMany,
    },
    submission: {
      findMany: async () => state.winners,
      count: async () => 0,
      update: async () => ({ id: 'sub' }),
    },
    user: {
      findMany: async () =>
        state.winners.map((winner) => ({
          id: winner.userId,
          referredById: null,
        })),
    },
    comment: {
      create: async () => ({ id: 'comment-1' }),
    },
  },
}));

import { POST } from '@/app/api/sponsor-dashboard/listing/[id]/announce/route';

async function announce(): Promise<Response> {
  background.pending = Promise.resolve();
  const response = await POST(
    new NextRequest('http://localhost/api/announce', { method: 'POST' }),
    { params: Promise.resolve({ id: 'listing-1' }) },
  );
  await background.pending;
  return response;
}

describe('announce winner emails', () => {
  beforeEach(() => {
    state.isWinnersAnnounced = false;
    state.isFndnPaying = false;
    state.listingType = 'bounty';
    mocks.updateMany.mockReset();
    mocks.updateMany.mockResolvedValue({ count: 1 });
    mocks.queueEmail.mockReset();
    mocks.queueEmail.mockResolvedValue(undefined);
  });

  it('[AC:#242/I242-11] announce queues exactly one email per winner with the right userId', async () => {
    const response = await announce();
    expect(response.status).toBe(200);

    const queued = mocks.queueEmail.mock.calls.map((call) => call[0]);
    expect(queued).toEqual([
      {
        type: 'announceWinners',
        id: 'listing-1',
        userId: 'sponsor-user',
        triggeredBy: 'sponsor-user',
      },
      {
        type: 'nonSTWinners',
        id: 'listing-1',
        userId: 'winner-a',
        triggeredBy: 'sponsor-user',
      },
      {
        type: 'nonSTWinners',
        id: 'listing-1',
        userId: 'winner-b',
        triggeredBy: 'sponsor-user',
      },
    ]);
  });

  it('does not queue emails when winners are already announced', async () => {
    state.isWinnersAnnounced = true;
    const response = await announce();
    expect(response.status).toBe(400);
    expect(mocks.queueEmail).not.toHaveBeenCalled();
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });

  it('does not queue emails when the compare-and-set update matches 0 rows', async () => {
    mocks.updateMany.mockResolvedValue({ count: 0 });
    const response = await announce();
    expect(response.status).toBe(409);
    expect(mocks.queueEmail).not.toHaveBeenCalled();
  });
});
