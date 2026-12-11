import type { NextApiResponse } from 'next';

import { internalErrorBody } from '@/lib/server/api-error';
import logger from '@/lib/server/log';
import { prisma } from '@/prisma';
import { omitUndefined } from '@/utils/omit-undefined';
import { safeStringify } from '@/utils/safeStringify';

import type { NextApiRequestWithUser } from '@/features/auth/types';
import { withAuth } from '@/features/auth/utils/withAuth';

async function handler(req: NextApiRequestWithUser, res: NextApiResponse) {
  const { listingId } = req.query;
  const userId = req.userId;

  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  if (!listingId || typeof listingId !== 'string') {
    return res.status(400).json({ error: 'Invalid or missing listingId' });
  }

  logger.debug(`Request query: ${safeStringify(req.query)}`);

  try {
    logger.debug(
      `Checking submission existence for listing ID: ${listingId} and user ID: ${userId}`,
    );
    const submission = await prisma.submission.findFirst({
      where: {
        listingId,
        userId,
        isActive: true,
        isArchived: false,
      },
      select: {
        id: true,
        status: true,
        isWinner: true,
        isPaid: true,
        winnerPosition: true,
        listing: {
          select: {
            isWinnersAnnounced: true,
            region: true,
          },
        },
        user: {
          select: {
            id: true,
          },
        },
      },
    });

    const responseData = omitUndefined({
      isSubmitted: !!submission,
      status: submission ? submission.status : null,
      id: submission?.id,
      ...(submission?.listing.isWinnersAnnounced
        ? {
            isWinner: submission.isWinner,
            isPaid: submission.isPaid,
            winnerPosition: submission.winnerPosition ?? undefined,
            listingRegion: submission.listing.region ?? undefined,
          }
        : {}),
    });

    logger.info(
      `Checked submission existence for listing ID: ${listingId} and user ID: ${userId}`,
    );
    res.status(200).json(responseData);
  } catch (error: any) {
    logger.error(
      `Error occurred while checking submission existence for listing ID=${listingId} and user ID=${userId}: ${safeStringify(error)}`,
    );
    res.status(500).json(internalErrorBody(error));
  }
}

export default withAuth(handler);
