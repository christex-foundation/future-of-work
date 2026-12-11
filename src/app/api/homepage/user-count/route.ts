import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

import logger from '@/lib/server/log';
import { PUBLIC_ROUTES } from '@/lib/server/public-routes';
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

    return NextResponse.json({ totalUsers });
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
