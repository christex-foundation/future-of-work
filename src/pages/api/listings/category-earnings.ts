import { type NextApiRequest, type NextApiResponse } from 'next';
import { z } from 'zod';

import { listingIdsWithParentSkills } from '@/lib/server/data/json-filters';
import logger from '@/lib/server/log';
// nosemgrep: christex.scs.rule1.no-db-in-routes -- ADR-0028 data layer
import { prisma } from '@/prisma';
import { setCacheHeaders } from '@/utils/cacheControl';

const CategoryEnum = z.enum(['design', 'content', 'development']);
export type CategoryKeys = z.infer<typeof CategoryEnum>;

const querySchema = z.object({
  filter: CategoryEnum,
});

export default async function categoryEarnings(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  try {
    const { filter } = querySchema.parse(req.query);

    const filterToSkillsMap: Record<CategoryKeys, string[]> = {
      development: ['Frontend', 'Backend', 'Blockchain', 'Mobile'],
      design: ['Design'],
      content: ['Content'],
    };

    const skillsToFilter = filterToSkillsMap[filter] || [];
    const skillListingIds = await listingIdsWithParentSkills(skillsToFilter);

    const result = await prisma.bounties.aggregate({
      where: {
        isWinnersAnnounced: true,
        isPublished: true,
        status: 'OPEN',
        ...(skillsToFilter.length > 0 ? { id: { in: skillListingIds } } : {}),
      },
      _sum: {
        usdValue: true,
      },
    });

    setCacheHeaders(res, {
      public: true,
      // 1 day
      maxAge: 24 * 60 * 60,
      sMaxAge: 24 * 60 * 60,
      staleWhileRevalidate: 60 * 60, // 1 hour
    });

    return res.status(200).json({
      totalEarnings: Math.round(result._sum.usdValue || 0),
    });
  } catch (error) {
    logger.error('Error in categoryEarnings:', error);
    return res.status(400).json({ error: 'Invalid request' });
  }
}
