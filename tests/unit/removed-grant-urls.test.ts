import type { GetServerSidePropsContext } from 'next';
import { describe, expect, it } from 'vitest';

import { getServerSideProps as listingTypeProps } from '@/pages/earn/listings/[type]/[slug]/index';
import { getServerSideProps as submissionIdProps } from '@/pages/earn/listings/[type]/[slug]/submission/[subid]';
import { getServerSideProps as submissionProps } from '@/pages/earn/listings/[type]/[slug]/submission/index';
import { getServerSideProps as winnerProps } from '@/pages/earn/listings/[type]/[slug]/winner';

function context(type: string, slug: string): GetServerSidePropsContext {
  return {
    params: { type, slug, subid: 'sub-1' },
    query: { type, slug, subid: 'sub-1' },
  } as unknown as GetServerSidePropsContext;
}

describe('removed grant listing URLs', () => {
  it('returns 404 from the listings type catch-all', async () => {
    await expect(
      listingTypeProps(context('grants', 'old-grant')),
    ).resolves.toEqual({
      notFound: true,
    });
    await expect(winnerProps(context('grants', 'old-grant'))).resolves.toEqual({
      notFound: true,
    });
    await expect(
      submissionProps(context('grants', 'old-grant')),
    ).resolves.toEqual({
      notFound: true,
    });
    await expect(
      submissionIdProps(context('grants', 'old-grant')),
    ).resolves.toEqual({
      notFound: true,
    });
  });

  it('still redirects a bounty slug to the listing page', async () => {
    await expect(
      listingTypeProps(context('bounties', 'open-listing')),
    ).resolves.toEqual({
      redirect: {
        destination: '/earn/listing/open-listing/',
        permanent: true,
      },
    });
  });
});
