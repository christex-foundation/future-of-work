import { headers } from 'next/headers';
import { NextResponse } from 'next/server';

import logger from '@/lib/server/log';
import { prisma } from '@/prisma';
import { safeStringify } from '@/utils/safeStringify';

import { getUserSession } from '@/features/auth/utils/getUserSession';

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
      FROM "User" u
      LEFT JOIN (
        SELECT
          s."userId",
          COUNT(*)::int as total_submissions,
          COUNT(CASE WHEN s."isWinner" = true AND l."isWinnersAnnounced" = true THEN 1 END)::int as wins,
          COALESCE(SUM(CASE WHEN s."isWinner" = true AND l."isWinnersAnnounced" = true THEN s."rewardInUSD" ELSE 0 END), 0)::float8 as listing_winnings
        FROM "Submission" s
        INNER JOIN "Bounties" l ON s."listingId" = l."id"
        WHERE s."userId" = ${userId}::text
        GROUP BY s."userId"
      ) submission_stats ON u."id" = submission_stats."userId"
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
