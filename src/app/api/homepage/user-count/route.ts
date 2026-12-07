import { type NextRequest, NextResponse } from 'next/server';

import logger from '@/lib/server/log';
import { PUBLIC_ROUTES } from '@/lib/server/public-routes';
// nosemgrep: christex.scs.rule1.no-db-in-routes -- ADR-0028 data layer
import { prisma } from '@/prisma';
import { safeStringify } from '@/utils/safeStringify';

const USER_COUNT_PATH = '/api/homepage/user-count';
if (!PUBLIC_ROUTES.has(USER_COUNT_PATH)) {
  throw new Error(`${USER_COUNT_PATH} must stay on the public-route list`);
}

export async function GET(_request: NextRequest) {
  try {
    const totalUsers = await prisma.user.count();

    logger.info('Successfully fetched user count', {
      totalUsers,
    });

    return NextResponse.json(
      { totalUsers },
      {
        headers: {
          'Cache-Control':
            'public, max-age=86400, s-maxage=86400, stale-while-revalidate=3600',
        },
      },
    );
  } catch (error: any) {
    logger.error('Error occurred while fetching user count', {
      error: safeStringify(error),
    });

    return NextResponse.json(
      { error: 'An error occurred while fetching the total user count' },
      { status: 500 },
    );
  }
}
