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
      SUM(CASE WHEN s."is_winner" = true AND b."is_winners_announced" = true THEN 1 ELSE 0 END)::int as wins,
      COALESCE(SUM(CASE WHEN s."is_winner" = true AND b."is_winners_announced" = true THEN s."reward_in_usd" ELSE 0 END), 0)::float8 as "listingWinnings"
    FROM "submission" s
    LEFT JOIN "bounties" b ON s."listing_id" = b."id"
    INNER JOIN "user" u ON u."username" = ${username}::text
    LEFT JOIN "agent" a ON a."user_id" = u."id"
    WHERE s."user_id" = u."id"
      OR (a."id" IS NOT NULL AND s."agent_id" = a."id")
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
    SELECT to_char(s."created_at", 'YYYY-MM') as ym,
           COALESCE(SUM(s."reward_in_usd"), 0)::float8 as amt
    FROM "submission" s
    INNER JOIN "bounties" b ON s."listing_id" = b."id"
    WHERE s."user_id" = ${userId}::text
      AND s."is_winner" = true AND b."is_winners_announced" = true
    GROUP BY to_char(s."created_at", 'YYYY-MM')
    ORDER BY ym ASC
  `;
}
