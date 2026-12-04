import type { GetServerSidePropsContext } from 'next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
});

vi.mock('next/font/local', () => ({
  default: () => ({ className: '', variable: '--font-test', style: {} }),
}));

const mocks = vi.hoisted(() => ({
  getListingDetailsBySlug: vi.fn(),
  getSubmissionCount: vi.fn(async () => 3),
  getWinningSubmissionsByListingId: vi.fn(async () => []),
  getSubmissionsData: vi.fn(),
}));

vi.mock('@/pages/api/listings/details/[slug]', () => ({
  getListingDetailsBySlug: mocks.getListingDetailsBySlug,
}));

vi.mock('@/pages/api/listings/[listingId]/submission-count', () => ({
  getSubmissionCount: mocks.getSubmissionCount,
}));

vi.mock('@/pages/api/listings/[listingId]/winners', () => ({
  getWinningSubmissionsByListingId: mocks.getWinningSubmissionsByListingId,
}));

vi.mock('@/pages/api/listings/submissions/[slug]', () => ({
  getSubmissionsData: mocks.getSubmissionsData,
}));

import { getServerSideProps as listingProps } from '@/pages/earn/listing/[slug]/index';
import { getServerSideProps as submissionProps } from '@/pages/earn/listing/[slug]/submission/index';
import { getServerSideProps as winnerProps } from '@/pages/earn/listing/[slug]/winner';

const existingListing = {
  id: 'listing-1',
  title: 'Open listing',
  slug: 'open-listing',
  type: 'bounty',
  isWinnersAnnounced: false,
  isPrivate: false,
  isPro: false,
  sponsorId: 'sponsor-1',
  description: 'Ship the work',
  sponsor: { name: 'Acme' },
};

function listingContext(slug: string): GetServerSidePropsContext {
  return {
    query: { slug },
    req: {
      headers: {
        host: 'localhost:3000',
        'x-forwarded-proto': 'http',
      },
    },
  } as unknown as GetServerSidePropsContext;
}

describe('GET /earn/listing/[slug]', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSubmissionCount.mockResolvedValue(3);
    mocks.getWinningSubmissionsByListingId.mockResolvedValue([]);
  });

  it('returns 404 when the listing slug does not exist', async () => {
    mocks.getListingDetailsBySlug.mockResolvedValue(null);

    await expect(
      listingProps(listingContext('no-such-listing')),
    ).resolves.toEqual({ notFound: true });
  });

  it('returns the listing when the slug exists', async () => {
    mocks.getListingDetailsBySlug.mockResolvedValue(existingListing);

    const result = await listingProps(listingContext('open-listing'));

    expect(result).toEqual(
      expect.objectContaining({
        props: expect.objectContaining({
          listing: expect.objectContaining({
            id: 'listing-1',
            slug: 'open-listing',
            title: 'Open listing',
          }),
        }),
      }),
    );
    expect(result).not.toEqual({ notFound: true });
  });

  it('returns 404 from the submission page when the listing slug does not exist', async () => {
    mocks.getSubmissionsData.mockResolvedValue({
      bounty: null,
      submission: [],
    });

    await expect(
      submissionProps(listingContext('no-such-listing')),
    ).resolves.toEqual({ notFound: true });
  });

  it('returns 404 from the winner page when the listing slug does not exist', async () => {
    mocks.getListingDetailsBySlug.mockResolvedValue(null);

    await expect(
      winnerProps(listingContext('no-such-listing')),
    ).resolves.toEqual({ notFound: true });
  });
});
