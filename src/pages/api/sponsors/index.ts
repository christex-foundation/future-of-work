import type { NextApiResponse } from 'next';

import { internalErrorBody } from '@/lib/server/api-error';
import logger from '@/lib/server/log';
// nosemgrep: christex.scs.rule1.no-db-in-routes -- ADR-0028 data layer
import { prisma } from '@/prisma';

import { type NextApiRequestWithUser } from '@/features/auth/types';
import { withAuth } from '@/features/auth/utils/withAuth';

async function user(req: NextApiRequestWithUser, res: NextApiResponse) {
  const userId = req.userId;

  try {
    const user = await prisma.user.findUnique({
      where: {
        id: userId as string,
      },
      include: {
        currentSponsor: true,
      },
    });

    if (!user) {
      logger.warn(`User not found: ${userId}`);
      return res.status(404).json({ error: 'User not found' });
    }

    logger.info(`Fetched current sponsor for user: ${userId}`);
    return res.status(200).json(user.currentSponsor);
  } catch (error: any) {
    logger.error(
      `Error occurred while fetching user ${userId}: ${error.message}`,
    );
    return res.status(500).json(internalErrorBody(error));
  }
}

export default withAuth(user);
