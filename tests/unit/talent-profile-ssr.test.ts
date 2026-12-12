import type { GetServerSidePropsContext } from 'next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
});

/** Shape of `prisma.poW.findMany` `select` on the talent profile GSSP. */
interface PowListRow {
  readonly id: string;
  readonly title: string;
  readonly link: string;
  readonly createdAt: Date;
}

const mocks = vi.hoisted(() => ({
  userFindUnique: vi.fn(),
  submissionFindMany: vi.fn(async () => []),
  submissionFindFirst: vi.fn(async () => null),
  poWFindMany: vi.fn(async (): Promise<PowListRow[]> => []),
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

import { PERSONAL_CACHE_CONTROL } from '@/lib/cache-control';
import { getServerSideProps } from '@/pages/earn/t/[slug]/index';
import { getServerSideProps as getProServerSideProps } from '@/pages/earn/t/[slug]/pro';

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

const cacheControl = (ctx: GetServerSidePropsContext): string | undefined => {
  const setHeader = ctx.res.setHeader as unknown as ReturnType<typeof vi.fn>;
  const match = [...setHeader.mock.calls]
    .reverse()
    .find((call) => call[0] === 'Cache-Control');
  return typeof match?.[1] === 'string' ? match[1] : undefined;
};

const expectPersonalHtmlCache = (ctx: GetServerSidePropsContext): void => {
  const value = cacheControl(ctx);
  expect(value).toBe(PERSONAL_CACHE_CONTROL);
  expect(value).not.toMatch(/\bpublic\b/);
  expect(value).not.toMatch(/s-maxage/i);
};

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

  it('[AC:#242/I242-6] profile GSSP is private, no-store and PoW is newest first', async () => {
    mocks.userFindUnique.mockResolvedValue(existingTalent);
    const powRows: PowListRow[] = [
      {
        id: 'pow-old',
        title: 'Older Proof',
        link: 'https://example.invalid/old',
        createdAt: new Date('2026-12-01T12:00:00.000Z'),
      },
      {
        id: 'pow-new',
        title: 'Brand New PoW',
        link: 'https://example.invalid/new',
        createdAt: new Date('2026-12-12T12:00:00.000Z'),
      },
    ];
    mocks.poWFindMany.mockResolvedValue(powRows);

    const ctx = context('alice');
    const result = await getServerSideProps(ctx);

    expectPersonalHtmlCache(ctx);
    expect(result).toEqual(
      expect.objectContaining({
        props: expect.objectContaining({
          work: [
            expect.objectContaining({
              kind: 'pow',
              id: 'pow-new',
              title: 'Brand New PoW',
            }),
            expect.objectContaining({
              kind: 'pow',
              id: 'pow-old',
              title: 'Older Proof',
            }),
          ],
        }),
      }),
    );
  });
});

describe('GET /earn/t/[slug]/pro', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('[AC:#242/I242-6] pro GSSP is private, no-store (not public, no s-maxage)', async () => {
    mocks.userFindUnique.mockResolvedValue(existingTalent);

    const ctx = context('alice');
    const result = await getProServerSideProps(ctx);

    expectPersonalHtmlCache(ctx);
    expect(result).toEqual(
      expect.objectContaining({
        props: expect.objectContaining({
          talent: expect.objectContaining({
            username: 'alice',
            firstName: 'Alice',
          }),
        }),
      }),
    );
  });
});
