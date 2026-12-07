import { headers } from 'next/headers';
import { NextResponse } from 'next/server';

import { withPersonalCache } from '@/lib/cache-control';
import logger from '@/lib/server/log';
import { PUBLIC_ROUTES } from '@/lib/server/public-routes';
// nosemgrep: christex.scs.rule1.no-db-in-routes -- ADR-0028 data layer
import { prisma } from '@/prisma';

import { getUserSession } from '@/features/auth/utils/getUserSession';

const PRO_PERKS_PATH = '/api/pro/perks';
if (!PUBLIC_ROUTES.has(PRO_PERKS_PATH)) {
  throw new Error(`${PRO_PERKS_PATH} must stay on the public-route list`);
}

async function getProPerks(): Promise<NextResponse> {
  try {
    const headersList = await headers();
    const sessionResponse = await getUserSession(headersList);

    let isPro = false;

    if (sessionResponse.status === 200 && sessionResponse.data) {
      const user = await prisma.user.findUnique({
        where: { id: sessionResponse.data.userId },
        select: { isPro: true },
      });
      isPro = user?.isPro ?? false;
    }

    const perks = await prisma.proPerks.findMany({
      orderBy: { id: 'asc' },
      select: {
        id: true,
        header: true,
        description: true,
        cta: true,
        logo: true,
        ...(isPro ? { ctaLink: true } : {}),
      },
    });

    return NextResponse.json({ perks }, { status: 200 });
  } catch (error) {
    logger.error('Error fetching pro perks:', error);
    return NextResponse.json(
      { error: 'Internal Server Error' },
      { status: 500 },
    );
  }
}

export async function GET(): Promise<Response> {
  return withPersonalCache(getProPerks)();
}
