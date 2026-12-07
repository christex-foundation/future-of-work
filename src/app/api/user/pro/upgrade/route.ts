import { headers } from 'next/headers';
import { NextResponse } from 'next/server';

import logger from '@/lib/server/log';
// nosemgrep: christex.scs.rule1.no-db-in-routes -- ADR-0028 data layer
import { prisma } from '@/prisma';
import { safeStringify } from '@/utils/safeStringify';

import { userSelectOptions } from '@/features/auth/constants/userSelectOptions';
import { getUserSession } from '@/features/auth/utils/getUserSession';
// nosemgrep: christex.scs.rule1.deny-by-default -- session via getUserSession/validateSession; requireAuth later
export async function POST(): Promise<NextResponse> {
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

    const existingUser = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        isPro: true,
      },
    });

    if (existingUser?.isPro) {
      logger.info(`User ${userId} is already Pro`);
      const updatedUser = await prisma.user.findUnique({
        where: { id: userId },
        select: userSelectOptions,
      });
      return NextResponse.json(updatedUser);
    }

    const stats = await prisma.$queryRaw<
      Array<{
        totalWinnings: number;
      }>
    >`
      SELECT
        COALESCE(submission_stats.listing_winnings, 0)::float8 as "totalWinnings"
      FROM "user" u
      LEFT JOIN (
        SELECT
          s."user_id",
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

    const totalWinnings = stats[0].totalWinnings;

    if (totalWinnings < 1000) {
      logger.warn(
        `User ${userId} attempted to upgrade to pro but only earned $${totalWinnings}`,
      );
      return NextResponse.json(
        {
          error: 'Not eligible for Pro',
          message: `You need to earn at least $1,000 to upgrade to Pro. You've earned $${totalWinnings.toFixed(2)}.`,
        },
        { status: 403 },
      );
    }

    await prisma.user.update({
      where: { id: userId },
      data: { isPro: true },
    });

    const updatedUser = await prisma.user.findUnique({
      where: { id: userId },
      select: userSelectOptions,
    });

    logger.info(`User ${userId} successfully upgraded to Pro`);

    return NextResponse.json(updatedUser);
  } catch (err) {
    logger.error(
      `Error occurred while upgrading user to Pro: ${safeStringify(err)}`,
    );
    return NextResponse.json(
      { error: 'Error occurred while upgrading to Pro.' },
      { status: 500 },
    );
  }
}
