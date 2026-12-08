// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { beforeEach, describe, expect, it, vi } from 'vitest';

const prismaMocks = vi.hoisted(() => ({
  findFirst: vi.fn(),
}));

vi.mock('@/prisma', () => ({
  prisma: {
    bounties: {
      findFirst: prismaMocks.findFirst,
    },
  },
}));

import { findPublishedListingOg } from '@/lib/server/data/listing-og';

const PUBLISHED_ID = '00000000-0000-4000-8000-000000000003';
const UNPUBLISHED_ID = '00000000-0000-4000-8000-000000000002';

describe('findPublishedListingOg', () => {
  beforeEach(() => {
    prismaMocks.findFirst.mockReset();
  });

  it('[AC:I274-2] does not query Prisma for a malformed listing id', async () => {
    await expect(findPublishedListingOg('not-a-uuid')).resolves.toBeNull();
    expect(prismaMocks.findFirst).not.toHaveBeenCalled();
  });

  it('[AC:I274-2] returns null for an unpublished listing', async () => {
    prismaMocks.findFirst.mockImplementation(
      async ({ where }: { where: { id: string; isPublished?: boolean } }) => {
        if (where.id === UNPUBLISHED_ID && where.isPublished === true) {
          return null;
        }
        if (where.id === UNPUBLISHED_ID) {
          return { title: 'SECRET UNPUBLISHED LISTING' };
        }
        return null;
      },
    );
    await expect(findPublishedListingOg(UNPUBLISHED_ID)).resolves.toBeNull();
  });

  it('[AC:I274-3] selects only public listing-page fields', async () => {
    prismaMocks.findFirst.mockResolvedValue({
      title: 'QA open bounty',
      type: 'bounty',
      token: 'USDC',
      rewardAmount: 100,
      compensationType: 'fixed',
      minRewardAsk: null,
      maxRewardAsk: null,
      sponsor: { name: 'QA Sponsor', logo: null, isVerified: true },
    });
    const listing = await findPublishedListingOg(PUBLISHED_ID);
    expect(listing?.title).toBe('QA open bounty');
    const select = prismaMocks.findFirst.mock.calls[0]?.[0]?.select;
    expect(select).toEqual({
      title: true,
      type: true,
      token: true,
      rewardAmount: true,
      compensationType: true,
      minRewardAsk: true,
      maxRewardAsk: true,
      sponsor: {
        select: { name: true, logo: true, isVerified: true },
      },
    });
    expect(select).not.toHaveProperty('poc');
    expect(JSON.stringify(select)).not.toContain('email');
  });
});
