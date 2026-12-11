import type { NextApiRequest, NextApiResponse } from 'next';
import { describe, expect, it } from 'vitest';

import relatedListings from '@/pages/api/listings/[listingId]/related';
import categoryEarnings from '@/pages/api/listings/category-earnings';
import searchHandler from '@/pages/api/search/[query]';
import {
  monthlyWinningsForUser,
  submissionStatsForUsername,
} from '@/lib/server/data/earn-profile';

import {
  createListing,
  createSponsor,
  createSubmission,
  createUser,
  dbId,
  pagesResponse,
} from './helpers';

function invoke(
  handler: (req: NextApiRequest, res: NextApiResponse) => unknown,
  query: Record<string, string>,
): Promise<{ statusCode: number; body: unknown }> {
  const response = pagesResponse();
  return Promise.resolve(
    handler(
      { query, headers: {}, cookies: {} } as unknown as NextApiRequest,
      response as unknown as NextApiResponse,
    ),
  ).then(() => ({
    statusCode: response.statusCode || 200,
    body: response.body,
  }));
}

describe('search listings', () => {
  it('[AC:I110-1] finds a listing by ILIKE title and skill filter', async () => {
    const sponsor = await createSponsor({
      name: `Acme Search Co ${dbId().slice(0, 8)}`,
    });
    const poc = await createUser({ currentSponsorId: sponsor.id });
    const listing = await createListing({
      sponsorId: sponsor.id,
      pocId: poc.id,
      title: 'UniqueZebra Design Sprint',
      skills: [{ skills: 'Design', subskills: ['Graphic Design'] }],
    });

    const { statusCode, body } = await invoke(searchHandler, {
      query: 'uniquezebra',
      skills: 'DESIGN',
    });
    expect(statusCode).toBe(200);
    const payload = body as {
      results: Array<{ id: string; searchType: string }>;
      bountiesCount: number;
    };
    expect(payload.results.some((row) => row.id === listing.id)).toBe(true);
    expect(payload.results[0]?.searchType).toBe('listing');
  });
});

describe('related listings', () => {
  it('[AC:I110-1] returns another listing sharing a parent skill', async () => {
    const sponsor = await createSponsor();
    const poc = await createUser({ currentSponsorId: sponsor.id });
    const source = await createListing({
      sponsorId: sponsor.id,
      pocId: poc.id,
      title: 'Source listing',
      skills: [{ skills: 'Frontend', subskills: ['React'] }],
    });
    const related = await createListing({
      sponsorId: sponsor.id,
      pocId: poc.id,
      title: 'Related listing',
      skills: [{ skills: 'Frontend', subskills: ['React', 'Next.js'] }],
    });

    const { statusCode, body } = await invoke(relatedListings, {
      listingId: source.id,
      take: '5',
    });
    expect(statusCode).toBe(200);
    const rows = body as Array<{ id: string }>;
    expect(rows.some((row) => row.id === related.id)).toBe(true);
    expect(rows.some((row) => row.id === source.id)).toBe(false);
  });
});

describe('category earnings', () => {
  it('[AC:I110-1] sums usdValue for announced Design listings', async () => {
    const sponsor = await createSponsor();
    const poc = await createUser({ currentSponsorId: sponsor.id });
    await createListing({
      sponsorId: sponsor.id,
      pocId: poc.id,
      skills: [{ skills: 'Design', subskills: ['Graphic Design'] }],
      isWinnersAnnounced: true,
    });

    const { statusCode, body } = await invoke(categoryEarnings, {
      filter: 'design',
    });
    expect(statusCode).toBe(200);
    const payload = body as { totalEarnings: number };
    expect(payload.totalEarnings).toBeGreaterThanOrEqual(100);
  });
});

describe('earn profile stats', () => {
  it('[AC:I110-1] counts wins and monthly winnings with to_char', async () => {
    const sponsor = await createSponsor();
    const poc = await createUser({ currentSponsorId: sponsor.id });
    const talent = await createUser({ username: `alice-${Date.now()}` });
    const listing = await createListing({
      sponsorId: sponsor.id,
      pocId: poc.id,
      isWinnersAnnounced: true,
    });
    await createSubmission({
      userId: talent.id,
      listingId: listing.id,
      isWinner: true,
      rewardInUSD: 250,
    });

    const stats = await submissionStatsForUsername(talent.username as string);
    expect(Number(stats.participations)).toBe(1);
    expect(Number(stats.wins)).toBe(1);
    expect(Number(stats.listingWinnings)).toBe(250);

    const monthly = await monthlyWinningsForUser(talent.id);
    expect(monthly[0]?.ym).toMatch(/^\d{4}-\d{2}$/);
    expect(Number(monthly[0]?.amt)).toBe(250);
  });
});
