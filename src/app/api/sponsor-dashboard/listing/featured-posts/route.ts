import { headers } from 'next/headers';
import { NextResponse } from 'next/server';

import logger from '@/lib/server/log';
// nosemgrep: christex.scs.rule1.no-db-in-routes -- ADR-0028 data layer
import { prisma } from '@/prisma';

import { validateSession } from '@/features/auth/utils/getSponsorSession';
import { buildFeaturedAvailabilityWhere } from '@/features/listing-builder/utils/featured-availability';

// nosemgrep: christex.scs.rule1.deny-by-default -- session via getUserSession/validateSession; requireAuth later
export async function POST() {
  const sessionResult = await validateSession(await headers());
  if ('error' in sessionResult) {
    return sessionResult.error;
  }

  try {
    const count = await prisma.bounties.count({
      where: buildFeaturedAvailabilityWhere(),
    });
    return NextResponse.json({ count });
  } catch (error) {
    logger.error('featured-posts error', error);
    return NextResponse.json({ error: 'Bad Request' }, { status: 400 });
  }
}
