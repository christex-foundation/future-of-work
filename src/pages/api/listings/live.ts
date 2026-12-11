import type { NextApiRequest, NextApiResponse } from 'next';

import logger from '@/lib/server/log';
import { prisma } from '@/prisma';
import type { BountiesFindManyArgs } from '@/prisma/models/Bounties';
import { getPrivyToken } from '@/features/auth/utils/getPrivyToken';
import { attachCommentCounts } from '@/lib/server/data/comment-counts';
import { listingSelect } from '@/features/listings/constants/schema';
import { liveListingType } from '@/features/listings/utils/listing-type-filter';
import {
  filterRegionCountry,
  getCombinedRegion,
  getParentRegions,
} from '@/features/listings/utils/region';

export default async function listings(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  const params = req.query;

  const type = liveListingType(params.type);
  const take = params.take ? parseInt(params.take as string, 10) : 10;
  const deadline = params.deadline as string;
  const exclusiveSponsorId = params.exclusiveSponsorId as string | undefined;
  let excludeIds = params['excludeIds[]'];
  if (typeof excludeIds === 'string') {
    excludeIds = [excludeIds];
  }

  const privyDid = await getPrivyToken(req);
  let userRegion;
  let userLocation;
  if (privyDid) {
    const user = await prisma.user.findFirst({
      where: { privyDid },
      select: { id: true, location: true, isBlocked: true },
    });

    if (user?.isBlocked) {
      logger.warn(`Blocked user attempted listing discovery: ${user.id}`);
      return res.status(403).json({ error: 'User is blocked' });
    }

    userRegion = user?.location ? getCombinedRegion(user.location) : undefined;
    userLocation = user?.location;
  }

  const listingQueryOptions: BountiesFindManyArgs = {
    where: {
      ...(excludeIds !== undefined ? { id: { notIn: excludeIds } } : {}),
      isPublished: true,
      isActive: true,
      isPrivate: false,
      isArchived: false,
      agentAccess: { not: 'AGENT_ONLY' },
      status: 'OPEN',
      deadline: { gte: deadline },
      type,
      region: {
        in: userRegion?.name
          ? [
              'Global',
              userRegion.name,
              ...(filterRegionCountry(userRegion, userLocation || '')
                ?.country || []),
              ...(getParentRegions(userRegion) || []),
            ]
          : ['Global'],
      },
      ...(exclusiveSponsorId !== undefined
        ? { sponsorId: exclusiveSponsorId }
        : {}),
    },
    select: listingSelect,
    take,
    orderBy: [{ deadline: 'asc' }, { winnersAnnouncedAt: 'desc' }],
  };

  try {
    const listings = await prisma.bounties.findMany(listingQueryOptions);
    res.status(200).json(await attachCommentCounts(listings));
  } catch (error) {
    logger.error(error);

    res.status(400).json({
      error,
      message: 'Error occurred while fetching listings',
    });
  }
}
