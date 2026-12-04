import type { GetServerSidePropsContext } from 'next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
});

const mocks = vi.hoisted(() => ({
  userFindUnique: vi.fn(),
  submissionFindMany: vi.fn(async () => []),
  submissionFindFirst: vi.fn(async () => null),
  poWFindMany: vi.fn(async () => []),
  talentRankingsFindFirst: vi.fn(async () => null),
  talentRankingsFindMany: vi.fn(async () => []),
  submissionStatsForUsername: vi.fn(async () => ({
    participations: 2,
    wins: 1,
    listingWinnings: 150,
  })),
  monthlyWinningsForUser: vi.fn(async () => []),
}));

vi.mock('@/prisma', () => ({
  prisma: {
    user: {
      findUnique: mocks.userFindUnique,
    },
    submission: {
      findMany: mocks.submissionFindMany,
      findFirst: mocks.submissionFindFirst,
    },
    poW: {
      findMany: mocks.poWFindMany,
    },
    talentRankings: {
      findFirst: mocks.talentRankingsFindFirst,
      findMany: mocks.talentRankingsFindMany,
    },
  },
}));

vi.mock('@/lib/server/data/earn-profile', () => ({
  submissionStatsForUsername: mocks.submissionStatsForUsername,
  monthlyWinningsForUser: mocks.monthlyWinningsForUser,
}));

import { getServerSideProps } from '@/pages/earn/t/[slug]/index';

const existingTalent = {
  id: 'user-1',
  twitter: null,
  linkedin: null,
  github: null,
  website: null,
  username: 'alice',
  workPrefernce: null,
  firstName: 'Alice',
  lastName: 'Doe',
  skills: [],
  photo: null,
  currentEmployer: null,
  location: null,
  private: false,
  isPro: false,
  isAgent: false,
};

function context(slug: string): GetServerSidePropsContext {
  return {
    query: { slug },
    res: { setHeader: vi.fn() },
  } as unknown as GetServerSidePropsContext;
}

describe('GET /earn/t/[slug]', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.submissionFindMany.mockResolvedValue([]);
    mocks.submissionFindFirst.mockResolvedValue(null);
    mocks.poWFindMany.mockResolvedValue([]);
    mocks.talentRankingsFindFirst.mockResolvedValue(null);
    mocks.talentRankingsFindMany.mockResolvedValue([]);
    mocks.submissionStatsForUsername.mockResolvedValue({
      participations: 2,
      wins: 1,
      listingWinnings: 150,
    });
    mocks.monthlyWinningsForUser.mockResolvedValue([]);
  });

  it('returns 404 when the username does not exist', async () => {
    mocks.userFindUnique.mockResolvedValue(null);

    await expect(getServerSideProps(context('no-such-user'))).resolves.toEqual({
      notFound: true,
    });
  });

  it('returns the talent profile when the username exists', async () => {
    mocks.userFindUnique.mockResolvedValue(existingTalent);

    const result = await getServerSideProps(context('Alice'));

    expect(result).toEqual(
      expect.objectContaining({
        props: expect.objectContaining({
          talent: expect.objectContaining({
            id: 'user-1',
            username: 'alice',
            firstName: 'Alice',
          }),
          stats: {
            participations: 2,
            wins: 1,
            totalWinnings: 150,
          },
        }),
      }),
    );
    expect(result).not.toEqual({ notFound: true });
  });
});
