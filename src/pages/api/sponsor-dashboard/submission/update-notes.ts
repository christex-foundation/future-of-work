import type { NextApiResponse } from 'next';

import { internalErrorBody } from '@/lib/server/api-error';
import logger from '@/lib/server/log';
// nosemgrep: christex.scs.rule1.no-db-in-routes -- ADR-0028 data layer
import { prisma } from '@/prisma';
import { safeStringify } from '@/utils/safeStringify';

import { type NextApiRequestWithSponsor } from '@/features/auth/types';
import { checkListingSponsorAuth } from '@/features/auth/utils/checkListingSponsorAuth';
import { withSponsorAuth } from '@/features/auth/utils/withSponsorAuth';

async function handler(req: NextApiRequestWithSponsor, res: NextApiResponse) {
  const userId = req.userId;

  if (!userId) {
    logger.warn('Invalid token: User ID not found');
    return res.status(400).json({ error: 'Invalid token' });
  }

  logger.debug(`Request body: ${safeStringify(req.body)}`);
  const { id, notes } = req.body;

  if (!id || notes === undefined) {
    logger.warn('Missing parameters: id and notes are required');
    return res.status(400).json({ error: 'id and notes are required' });
  }

  try {
    const currentSubmission = await prisma.submission.findUnique({
      where: { id },
    });

    if (!currentSubmission) {
      logger.warn(`Submission with ID ${id} not found`);
      return res.status(404).json({
        message: `Submission with ID ${id} not found.`,
      });
    }

    const userSponsorId = req.userSponsorId;

    const { error } = await checkListingSponsorAuth(
      userSponsorId,
      currentSubmission.listingId,
    );
    if (error) {
      const { status, message } = error;
      return res.status(status).json({ error: message });
    }

    logger.debug(`Updating submission with ID: ${id} with notes`);

    const result = await prisma.submission.update({
      where: { id },
      data: { notes },
    });

    logger.info(`Successfully updated submission with ID: ${id} with notes`);
    return res.status(200).json(result);
  } catch (error: any) {
    logger.error(
      `Error occurred while updating submission with ID ${id} with notes: ${error.message}`,
    );
    return res.status(500).json(internalErrorBody(error));
  }
}

export default withSponsorAuth(handler);
