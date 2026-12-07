import { type NextRequest, NextResponse } from 'next/server';

import logger from '@/lib/server/log';
import { PUBLIC_ROUTES } from '@/lib/server/public-routes';
// nosemgrep: christex.scs.rule1.no-db-in-routes -- ADR-0028 data layer
import { prisma } from '@/prisma';
import { safeStringify } from '@/utils/safeStringify';

const SPONSOR_COUNT_PATH = '/api/homepage/sponsor-count';
if (!PUBLIC_ROUTES.has(SPONSOR_COUNT_PATH)) {
  throw new Error(`${SPONSOR_COUNT_PATH} must stay on the public-route list`);
}

export async function GET(_request: NextRequest) {
  try {
    const sponsorCount = await prisma.sponsors.count();

    const roundedSponsorCount = Math.ceil(sponsorCount / 10) * 10;

    logger.info('Successfully fetched sponsor count', {
      totalSponsors: roundedSponsorCount,
    });

    return NextResponse.json(
      { totalSponsors: roundedSponsorCount },
      {
        headers: {
          'Cache-Control':
            'public, max-age=86400, s-maxage=86400, stale-while-revalidate=3600',
        },
      },
    );
  } catch (error: any) {
    logger.error('Error occurred while fetching sponsor count', {
      error: safeStringify(error),
    });

    return NextResponse.json(
      { error: 'An error occurred while fetching the total sponsor count' },
      { status: 500 },
    );
  }
}
