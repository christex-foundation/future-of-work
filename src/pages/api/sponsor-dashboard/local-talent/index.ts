import type { NextApiResponse } from 'next';

import { internalErrorBody } from '@/lib/server/api-error';
import logger from '@/lib/server/log';
// nosemgrep: christex.scs.rule1.no-db-in-routes -- ADR-0028 data layer
import { prisma } from '@/prisma';
import { safeStringify } from '@/utils/safeStringify';

import { type NextApiRequestWithSponsor } from '@/features/auth/types';
import { withSponsorAuth } from '@/features/auth/utils/withSponsorAuth';

declare global {
  interface BigInt {
    toJSON(): string;
  }
}

BigInt.prototype.toJSON = function () {
  return String(this);
};

async function handler(_req: NextApiRequestWithSponsor, res: NextApiResponse) {
  try {
    logger.debug('Fetching user details with optimized query');

    const rankedTalent = await prisma.$queryRaw<
      Array<{
        id: string;
        firstName: string | null;
        lastName: string | null;
        email: string;
        skills: any;
        telegram: string | null;
        twitter: string | null;
        website: string | null;
        discord: string | null;
        username: string | null;
        photo: string | null;
        bio: string | null;
        community: any;
        interests: any;
        createdAt: Date;
        totalSubmissions: number;
        wins: number;
        totalEarnings: number;
        rank: number;
      }>
    >`
      WITH user_stats AS (
        SELECT
          u."id",
          u."first_name" as "firstName",
          u."last_name" as "lastName",
          u."email",
          u."skills",
          u."telegram",
          u."twitter",
          u."website",
          u."discord",
          u."username",
          u."photo",
          u."bio",
          u."community",
          u."interests",
          u."created_at" as "createdAt",
          COALESCE(submission_stats.total_submissions, 0)::int as "totalSubmissions",
          COALESCE(submission_stats.wins, 0)::int as wins,
          COALESCE(submission_stats.listing_winnings, 0)::float8 as "totalEarnings"
        FROM "user" u
        LEFT JOIN (
          SELECT
            s."user_id",
            COUNT(*)::int as total_submissions,
            COUNT(CASE WHEN s."is_winner" = true AND l."is_winners_announced" = true THEN 1 END)::int as wins,
            COALESCE(SUM(CASE WHEN s."is_winner" = true AND l."is_winners_announced" = true THEN s."reward_in_usd" ELSE 0 END), 0)::float8 as listing_winnings
          FROM "submission" s
          INNER JOIN "bounties" l ON s."listing_id" = l."id"
          GROUP BY s."user_id"
        ) submission_stats ON u."id" = submission_stats."user_id"
        WHERE u."is_talent_filled" = true
          AND u."is_blocked" = false
      )
      SELECT
        *,
        ROW_NUMBER() OVER (ORDER BY "totalEarnings" DESC, wins DESC, "totalSubmissions" DESC)::int as "rank"
      FROM user_stats
      ORDER BY "totalEarnings" DESC, wins DESC, "totalSubmissions" DESC
    `;

    logger.info('Successfully fetched and processed user details');
    res.status(200).json(rankedTalent);
  } catch (error: any) {
    logger.error(
      `Error fetching and processing users: ${safeStringify(error)}`,
    );
    res.status(500).json(internalErrorBody(error));
  }
}

export default withSponsorAuth(handler);
