import type { NextApiRequest, NextApiResponse } from 'next';

import logger from '@/lib/server/log';
import { prisma } from '@/prisma';
import { safeStringify } from '@/utils/safeStringify';

export default async function liveOpportunities(
  _: NextApiRequest,
  res: NextApiResponse,
) {
  try {
    const result = await prisma.bounties.aggregate({
      where: {
        status: 'OPEN',
        isPublished: true,
        isArchived: false,
        isPrivate: false,
        isActive: true,
        isWinnersAnnounced: false,
        deadline: {
          gt: new Date(),
        },
      },
      _sum: {
        usdValue: true,
      },
    });

    return res.status(200).json({
      totalUsdValue: Math.round(result._sum.usdValue || 0),
    });
  } catch (error) {
    logger.error(`Error fetching live opportunities: ${safeStringify(error)}`);
    return res
      .status(500)
      .json({ error: 'Failed to fetch live opportunities' });
  }
}
