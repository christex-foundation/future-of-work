import type { NextApiRequest, NextApiResponse } from 'next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const ids = vi.hoisted(() => ({
  userId: '',
  sponsorId: '',
  listingId: '',
}));

vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
}));

vi.mock('@/features/auth/utils/getUserSession', () => ({
  getUserSession: async () => ({
    status: 200,
    data: { userId: ids.userId },
  }),
}));

vi.mock('@/features/auth/utils/getSponsorSession', () => ({
  validateSession: async () => ({
    session: { userId: ids.userId },
  }),
}));

vi.mock('@/features/auth/utils/withSponsorAuth', () => ({
  withSponsorAuth: (handler: Function) => handler,
}));

import { GET as scoutGet } from '@/app/api/sponsor-dashboard/listing/[id]/scout/route';
import { POST as proUpgrade } from '@/app/api/user/pro/upgrade/route';
import { GET as userStats } from '@/app/api/user/stats/route';
import listingsHandler from '@/pages/api/sponsor-dashboard/listings/index';
import localTalentHandler from '@/pages/api/sponsor-dashboard/local-talent/index';
import { prisma } from '@/prisma';

import {
  createListing,
  createSponsor,
  createSubmission,
  createUser,
  dbId,
  enableScoutInvite,
  pagesResponse,
} from './helpers';

describe('user stats and pro upgrade', () => {
  it('returns participations and winnings for the signed-in user', async () => {
    const sponsor = await createSponsor();
    const poc = await createUser({ currentSponsorId: sponsor.id });
    const talent = await createUser();
    ids.userId = talent.id;
    const listing = await createListing({
      sponsorId: sponsor.id,
      pocId: poc.id,
      isWinnersAnnounced: true,
    });
    await createSubmission({
      userId: talent.id,
      listingId: listing.id,
      isWinner: true,
      rewardInUSD: 400,
    });

    const statsResponse = await userStats();
    expect(statsResponse.status).toBe(200);
    const stats = (await statsResponse.json()) as {
      participations: number;
      wins: number;
      totalWinnings: number;
    };
    expect(stats.participations).toBe(1);
    expect(stats.wins).toBe(1);
    expect(stats.totalWinnings).toBe(400);

    const upgradeResponse = await proUpgrade();
    expect(upgradeResponse.status).toBe(403);
  });
});

describe('sponsor-dashboard listings', () => {
  it('returns the sponsor listing with boolean flags', async () => {
    const sponsor = await createSponsor();
    const poc = await createUser({
      currentSponsorId: sponsor.id,
      role: 'GOD',
    });
    const listing = await createListing({
      sponsorId: sponsor.id,
      pocId: poc.id,
    });

    const response = pagesResponse();
    await listingsHandler(
      {
        userSponsorId: sponsor.id,
        userId: poc.id,
        query: {},
        headers: {},
        cookies: {},
      } as unknown as NextApiRequest,
      response as unknown as NextApiResponse,
    );

    expect(response.statusCode || 200).toBe(200);
    const rows = response.body as Array<{
      id: string;
      isFndnPaying: boolean;
      isPro: boolean;
    }>;
    const found = rows.find((row) => row.id === listing.id);
    expect(found).toBeTruthy();
    expect(found?.isFndnPaying).toBe(false);
    expect(found?.isPro).toBe(false);
  });
});

describe('local talent', () => {
  it('ranks users in the sponsor chapter countries', async () => {
    const sponsor = await createSponsor();
    const chapter = await prisma.chapter.create({
      data: {
        id: dbId(),
        name: `Chapter ${dbId().slice(0, 8)}`,
        slug: `chapter-${dbId().slice(0, 8)}`,
        region: 'Sierra Leone',
        countries: ['Sierra Leone'],
        sponsorId: sponsor.id,
      },
    });
    const god = await createUser({
      role: 'GOD',
      currentSponsorId: sponsor.id,
      location: 'Sierra Leone',
    });
    ids.userId = god.id;

    const response = pagesResponse();
    await localTalentHandler(
      {
        userId: god.id,
        userSponsorId: sponsor.id,
        query: {},
        headers: {},
        cookies: {},
      } as unknown as NextApiRequest,
      response as unknown as NextApiResponse,
    );

    expect(response.statusCode || 200).toBe(200);
    const rows = response.body as Array<{ id: string; rank: number }>;
    expect(rows.some((row) => row.id === god.id)).toBe(true);
    expect(chapter.id).toBeTruthy();
  });
});

describe('scout insert', () => {
  beforeEach(() => {
    ids.userId = '';
    ids.listingId = '';
  });

  it('inserts scouts with bound listing id and quoted identifiers', async () => {
    const sponsor = await createSponsor();
    const poc = await createUser({ currentSponsorId: sponsor.id });
    const talent = await createUser({
      skills: [{ skills: 'Frontend', subskills: ['React'] }],
    });
    await enableScoutInvite(talent.id);
    const listing = await createListing({
      sponsorId: sponsor.id,
      pocId: poc.id,
      skills: [{ skills: 'Frontend', subskills: ['React'] }],
    });
    const prior = await createListing({
      sponsorId: sponsor.id,
      pocId: poc.id,
      isWinnersAnnounced: true,
      skills: [{ skills: 'Frontend', subskills: ['React'] }],
    });
    await createSubmission({
      userId: talent.id,
      listingId: prior.id,
      isWinner: true,
      rewardInUSD: 50,
    });

    ids.userId = poc.id;
    ids.listingId = listing.id;

    const response = await scoutGet(new Request('http://127.0.0.1/scout'), {
      params: Promise.resolve({ id: listing.id }),
    });
    expect(response.status).toBe(200);

    const scouts = await prisma.scouts.findMany({
      where: { listingId: listing.id },
    });
    expect(scouts.length).toBeGreaterThan(0);
    expect(scouts.some((scout) => scout.userId === talent.id)).toBe(true);
  });
});
