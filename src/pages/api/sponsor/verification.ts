import type { NextApiResponse } from 'next';

import { internalErrorBody } from '@/lib/server/api-error';
import logger from '@/lib/server/log';
// nosemgrep: christex.scs.rule1.no-db-in-routes -- ADR-0028 data layer
import { prisma } from '@/prisma';
import { safeStringify } from '@/utils/safeStringify';

import { type NextApiRequestWithUser } from '@/features/auth/types';
import { withAuth } from '@/features/auth/utils/withAuth';
import { extractSocialUsername } from '@/features/social/utils/extractUsername';
import { sponsorVerificationSchema } from '@/features/sponsor/utils/sponsorVerificationSchema';

async function verification(req: NextApiRequestWithUser, res: NextApiResponse) {
  const { userId } = req;

  if (req.method !== 'POST') {
    return res.status(405).json({ message: 'Method not allowed' });
  }

  logger.debug(`Request body: ${safeStringify(req.body)}`);
  const { telegram, ...rest } = req.body;
  const telegramUsernameExtracted = extractSocialUsername('telegram', telegram);

  const data = {
    ...rest,
    telegram: telegramUsernameExtracted,
  };

  try {
    const validationResult = sponsorVerificationSchema.safeParse(data);

    if (!validationResult.success) {
      return res.status(400).json({
        error: JSON.stringify(validationResult.error.formErrors),
        message: 'Invalid verification data',
      });
    }

    const user = await prisma.user.findUnique({
      where: {
        id: userId as string,
      },
    });

    if (!user || !user.currentSponsorId) {
      return res.status(404).json({ message: 'User not found' });
    }

    const listing = await prisma.bounties.findFirst({
      where: {
        id: validationResult.data.listingId,
        sponsorId: user.currentSponsorId,
      },
      select: {
        id: true,
        status: true,
      },
    });

    if (!listing) {
      return res.status(404).json({ message: 'Listing not found' });
    }

    if (listing.status !== 'VERIFYING') {
      return res.status(409).json({
        message: 'Listing is not awaiting sponsor verification',
      });
    }

    const sponsor = await prisma.sponsors.update({
      where: {
        id: user.currentSponsorId,
      },
      data: {
        verificationInfo: validationResult.data,
      },
    });

    return res.status(200).json(sponsor);
  } catch (error: any) {
    logger.error(
      `User ${userId} unable to update verification: ${safeStringify(error)}`,
    );

    return res.status(500).json(internalErrorBody(error));
  }
}

export default withAuth(verification);
