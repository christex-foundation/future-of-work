import type { NextApiResponse } from 'next';

import logger from '@/lib/server/log';
// nosemgrep: christex.scs.rule1.no-db-in-routes -- ADR-0028 data layer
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
        b."is_published" as "isPublished",
        b."published_at" as "publishedAt",
        b."rewards",
        b."reward_amount" as "rewardAmount",
        (SELECT COUNT(*)::int FROM "submission" s WHERE s."listing_id" = b."id" AND s."is_paid" = true) as "totalPaymentsMade",
        b."max_bonus_spots" as "maxBonusSpots",
        b."is_winners_announced" as "isWinnersAnnounced",
        b."max_reward_ask" as "maxRewardAsk",
        b."min_reward_ask" as "minRewardAsk",
        b."compensation_type" as "compensationType",
        b."created_at" as "createdAt",
        b."is_fndn_paying" as "isFndnPaying",
        b."usd_value" as "usdValue",
        b."is_pro" as "isPro",
        (SELECT COUNT(*)::int FROM "submission" s WHERE s."listing_id" = b."id") as "submissionCount"
      FROM "bounties" b
      WHERE b."is_active" = true
        AND b."is_archived" = false
        AND b."sponsor_id" = ${userSponsorId}::text
        AND b."status" <> ${status.CLOSED}
      ORDER BY b."created_at" DESC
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
