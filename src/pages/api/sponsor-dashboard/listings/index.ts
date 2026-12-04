import type { NextApiResponse } from 'next';

import logger from '@/lib/server/log';
import { prisma } from '@/prisma';
import { status } from '@/prisma/enums';

import type { NextApiRequestWithSponsor } from '@/features/auth/types';
import { withSponsorAuth } from '@/features/auth/utils/withSponsorAuth';

type SponsorListing = {
  type: string;
  id: string;
  title: string;
  slug: string;
  token: string | null;
  status: string;
  deadline: Date | null;
  isPublished: boolean;
  publishedAt: Date | null;
  rewards: any;
  rewardAmount: number | null;
  totalPaymentsMade: number;
  isWinnersAnnounced: boolean | null;
  maxRewardAsk: number | null;
  minRewardAsk: number | null;
  maxBonusSpots: number | null;
  compensationType: string | null;
  createdAt: Date;
  submissionCount: number;
  isFndnPaying: string;
  isPro: boolean;
};

async function handler(
  req: NextApiRequestWithSponsor,
  res: NextApiResponse,
): Promise<void> {
  const userSponsorId = req.userSponsorId;
  try {
    const data: SponsorListing[] = await prisma.$queryRaw<SponsorListing[]>`
      SELECT
        b."type" as type,
        b."id",
        b."title",
        b."slug",
        b."token",
        b."status",
        b."deadline",
        b."isPublished",
        b."publishedAt",
        b."rewards",
        b."rewardAmount",
        (SELECT COUNT(*)::int FROM "Submission" s WHERE s."listingId" = b."id" AND s."isPaid" = true) as "totalPaymentsMade",
        b."maxBonusSpots",
        b."isWinnersAnnounced",
        b."maxRewardAsk",
        b."minRewardAsk",
        b."compensationType",
        b."createdAt",
        b."isFndnPaying",
        b."usdValue",
        b."isPro",
        (SELECT COUNT(*)::int FROM "Submission" s WHERE s."listingId" = b."id") as "submissionCount"
      FROM "Bounties" b
      WHERE b."isActive" = true
        AND b."isArchived" = false
        AND b."sponsorId" = ${userSponsorId}::text
        AND b."status" <> ${status.CLOSED}
      ORDER BY b."createdAt" DESC
    `;

    const serializedData = data.map((item) => ({
      ...item,
      submissionCount: Number(item.submissionCount),
      isFndnPaying: Boolean(item.isFndnPaying),
      isPro: Boolean(item.isPro),
    }));

    logger.info(`Successfully fetched listings for sponsor ${userSponsorId}`);
    res.status(200).json(serializedData);
  } catch (err: any) {
    logger.error(
      `Error fetching listings for sponsor ${userSponsorId}: ${err.message}`,
    );
    res.status(400).json({ err: 'Error occurred while fetching listings.' });
  }
}

export default withSponsorAuth(handler);
