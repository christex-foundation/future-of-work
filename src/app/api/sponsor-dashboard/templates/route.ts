import { headers } from 'next/headers';
import { type NextRequest, NextResponse } from 'next/server';

import { internalErrorBody } from '@/lib/server/api-error';
import logger from '@/lib/server/log';
// nosemgrep: christex.scs.rule1.no-db-in-routes -- ADR-0028 data layer
import { prisma } from '@/prisma';
import type { BountyType } from '@/prisma/enums';
import { type BountiesTemplatesGetPayload } from '@/prisma/models';
import { safeStringify } from '@/utils/safeStringify';

import { validateSession } from '@/features/auth/utils/getSponsorSession';

export type BountyTemplateWithSponsor = BountiesTemplatesGetPayload<{
  select: {
    id: true;
    title: true;
    description: true;
    skills: true;
    rewards: true;
    rewardAmount: true;
    minRewardAsk: true;
    maxRewardAsk: true;
    maxBonusSpots: true;
    emoji: true;
    compensationType: true;
    type: true;
    token: true;
    color: true;
    language: true;
    region: true;
    slug: true;
    Bounties: {
      select: {
        sponsor: {
          select: {
            name: true;
            logo: true;
          };
        };
      };
    };
  };
}>;

// nosemgrep: christex.scs.rule1.deny-by-default -- session via getUserSession/validateSession; requireAuth later
export async function GET(request: NextRequest) {
  const sessionResult = await validateSession(await headers());
  if ('error' in sessionResult) {
    return sessionResult.error;
  }

  const { searchParams } = new URL(request.url);
  const type = searchParams.get('type') as BountyType;

  logger.debug(
    `Request query: ${safeStringify(Object.fromEntries(searchParams))}`,
  );

  try {
    logger.debug(`Fetching bounty templates of type: ${type}`);
    const result = await prisma.bountiesTemplates.findMany({
      where: {
        isActive: true,
        isArchived: false,
        type,
      },
      take: 20,
      select: {
        id: true,
        title: true,
        description: true,
        skills: true,
        rewards: true,
        rewardAmount: true,
        minRewardAsk: true,
        maxRewardAsk: true,
        maxBonusSpots: true,
        emoji: true,
        compensationType: true,
        type: true,
        token: true,
        color: true,
        language: true,
        region: true,
        slug: true,
        Bounties: {
          distinct: ['sponsorId'],
          take: 3,
          orderBy: {
            createdAt: 'desc',
          },
          select: {
            sponsor: {
              select: {
                name: true,
                logo: true,
              },
            },
          },
          where: {
            isPublished: true,
            status: 'OPEN',
            isPrivate: false,
            isActive: true,
          },
        },
      },
    });

    if (result.length === 0) {
      logger.warn(`No bounty templates found for type: ${type}`);
      return NextResponse.json(
        {
          message: `No bounty templates found for type=${type}.`,
        },
        { status: 404 },
      );
    }

    logger.info(`Successfully fetched bounty templates for type: ${type}`);
    return NextResponse.json(result, { status: 200 });
  } catch (err: unknown) {
    return NextResponse.json(internalErrorBody(err), { status: 500 });
  }
}
