import type { NextApiResponse } from 'next';

import logger from '@/lib/server/log';
// nosemgrep: christex.scs.rule1.no-db-in-routes -- ADR-0028 data layer
import { prisma } from '@/prisma';
import { status } from '@/prisma/enums';

import { type NextApiRequestWithSponsor } from '@/features/auth/types';
import { withSponsorAuth } from '@/features/auth/utils/withSponsorAuth';

export type SponsorStats = {
  yearOnPlatform: number;
  totalRewardAmount: number;
  totalListings: number;
  totalSubmissionsAndApplications: number;
  completionRate: number;
};

export async function getSponsorStats(
  sponsorId: string,
): Promise<SponsorStats | null> {
  const sponsor = await prisma.sponsors.findUnique({
    where: { id: sponsorId },
    select: { createdAt: true },
  });

  if (!sponsor) {
    return null;
  }

  const yearOnPlatform = sponsor.createdAt.getFullYear();

  const [
    totalListingRewards,
    totalListings,
    totalSubmissions,
    eligibleBounties,
  ] = await Promise.all([
    prisma.bounties.aggregate({
      _sum: { usdValue: true },
      where: {
        isWinnersAnnounced: true,
        isPublished: true,
        status: status.OPEN,
        sponsorId,
      },
    }),
    prisma.bounties.count({
      where: {
        sponsorId,
        isActive: true,
        isArchived: false,
        status: status.OPEN,
      },
    }),
    prisma.submission.count({
      where: {
        listing: {
          sponsorId,
          isActive: true,
          isArchived: false,
          status: status.OPEN,
        },
      },
    }),
    prisma.bounties.findMany({
      where: {
        sponsorId,
        isPublished: true,
        isPrivate: false,
        type: 'bounty',
        deadline: {
          lt: new Date(),
        },
      },
      select: {
        id: true,
        isWinnersAnnounced: true,
        _count: {
          select: {
            Submission: true,
          },
        },
      },
    }),
  ]);

  const eligibleBountiesWithMinSubmissions = eligibleBounties.filter(
    (b) => b._count.Submission >= 3,
  );

  const completedBounties = eligibleBountiesWithMinSubmissions.filter(
    (b) => b.isWinnersAnnounced,
  ).length;

  const totalRewardAmount = totalListingRewards._sum.usdValue || 0;
  const totalSubmissionsAndApplications = totalSubmissions;

  const completionRate =
    eligibleBountiesWithMinSubmissions.length > 0
      ? (completedBounties / eligibleBountiesWithMinSubmissions.length) * 100
      : 0;

  return {
    yearOnPlatform,
    totalRewardAmount,
    totalListings,
    totalSubmissionsAndApplications,
    completionRate,
  };
}

async function handler(req: NextApiRequestWithSponsor, res: NextApiResponse) {
  try {
    if (!req.userSponsorId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const stats = await getSponsorStats(req.userSponsorId);

    if (!stats) {
      return res.status(404).json({ error: 'Sponsor not found' });
    }

    return res.status(200).json(stats);
  } catch (error: any) {
    logger.error(
      `Error fetching sponsor statistics for user ${req.userId}: ${error.message}`,
    );
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}

export default withSponsorAuth(handler);
