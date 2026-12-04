import { prisma } from '@/prisma';

export type EarnProfileSubmissionStats = {
  readonly participations: number;
  readonly wins: number;
  readonly listingWinnings: number;
};

export type EarnProfileMonthlyWinning = {
  readonly ym: string;
  readonly amt: number;
};

export async function submissionStatsForUsername(
  username: string,
): Promise<EarnProfileSubmissionStats> {
  const rows = await prisma.$queryRaw<EarnProfileSubmissionStats[]>`
    SELECT
      COUNT(*)::int as participations,
      SUM(CASE WHEN s."isWinner" = true AND b."isWinnersAnnounced" = true THEN 1 ELSE 0 END)::int as wins,
      COALESCE(SUM(CASE WHEN s."isWinner" = true AND b."isWinnersAnnounced" = true THEN s."rewardInUSD" ELSE 0 END), 0)::float8 as "listingWinnings"
    FROM "Submission" s
    LEFT JOIN "Bounties" b ON s."listingId" = b."id"
    INNER JOIN "User" u ON u."username" = ${username}::text
    LEFT JOIN "Agent" a ON a."userId" = u."id"
    WHERE s."userId" = u."id"
      OR (a."id" IS NOT NULL AND s."agentId" = a."id")
  `;
  return (
    rows[0] ?? {
      participations: 0,
      wins: 0,
      listingWinnings: 0,
    }
  );
}

export async function monthlyWinningsForUser(
  userId: string,
): Promise<EarnProfileMonthlyWinning[]> {
  return prisma.$queryRaw<EarnProfileMonthlyWinning[]>`
    SELECT to_char(s."createdAt", 'YYYY-MM') as ym,
           COALESCE(SUM(s."rewardInUSD"), 0)::float8 as amt
    FROM "Submission" s
    INNER JOIN "Bounties" b ON s."listingId" = b."id"
    WHERE s."userId" = ${userId}::text
      AND s."isWinner" = true AND b."isWinnersAnnounced" = true
    GROUP BY to_char(s."createdAt", 'YYYY-MM')
    ORDER BY ym ASC
  `;
}
