import { headers } from 'next/headers';
import { NextResponse } from 'next/server';

import logger from '@/lib/server/log';
// nosemgrep: christex.scs.rule1.no-db-in-routes -- ADR-0028 data layer
import { prisma } from '@/prisma';
import { safeStringify } from '@/utils/safeStringify';

import { getUserSession } from '@/features/auth/utils/getUserSession';

// nosemgrep: christex.scs.rule1.deny-by-default -- session via getUserSession/validateSession; requireAuth later
export async function GET(): Promise<NextResponse> {
  try {
    const headersList = await headers();
    const sessionResponse = await getUserSession(headersList);

    if (sessionResponse.status !== 200 || !sessionResponse.data) {
      return NextResponse.json(
        { error: sessionResponse.error },
        { status: sessionResponse.status },
      );
    }

    const { userId } = sessionResponse.data;

    if (!userId) {
      logger.warn('Invalid token - No user id found');
      return NextResponse.json({ error: 'Invalid token' }, { status: 400 });
    }

    const stats = await prisma.$queryRaw<
      Array<{
        participations: bigint;
        wins: bigint;
        totalWinnings: number;
      }>
    >`
      SELECT
        COALESCE(submission_stats.total_submissions, 0)::int as participations,
        COALESCE(submission_stats.wins, 0)::int as wins,
        COALESCE(submission_stats.listing_winnings, 0)::float8 as "totalWinnings"
      FROM "user" u
      LEFT JOIN (
        SELECT
          s."user_id",
          COUNT(*)::int as total_submissions,
          COUNT(CASE WHEN s."is_winner" = true AND l."is_winners_announced" = true THEN 1 END)::int as wins,
          COALESCE(SUM(CASE WHEN s."is_winner" = true AND l."is_winners_announced" = true THEN s."reward_in_usd" ELSE 0 END), 0)::float8 as listing_winnings
        FROM "submission" s
        INNER JOIN "bounties" l ON s."listing_id" = l."id"
        WHERE s."user_id" = ${userId}::text
        GROUP BY s."user_id"
      ) submission_stats ON u."id" = submission_stats."user_id"
      WHERE u."id" = ${userId}::text
    `;

    if (!stats || stats.length === 0 || !stats[0]) {
      logger.warn(`User not found for id: ${userId}`);
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const result = stats[0];
    const participations = Number(result.participations);
    const wins = Number(result.wins);
    const totalWinnings = result.totalWinnings;

    logger.info(
      `User data retrieved successfully: participations=${participations}, wins=${wins}, totalWinnings=${totalWinnings}`,
    );

    return NextResponse.json({ participations, wins, totalWinnings });
  } catch (err) {
    logger.error(
      `Error occurred while processing the request: ${safeStringify(err)}`,
    );
    return NextResponse.json(
      { error: 'Error occurred while processing the request.' },
      { status: 500 },
    );
  }
}
