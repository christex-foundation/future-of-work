import type { NextApiResponse } from 'next';
import Papa from 'papaparse';

import { type Prisma } from '@/generated/prisma/client';
import { type Skills } from '@/interface/skills';
import { internalErrorBody } from '@/lib/server/api-error';
import logger from '@/lib/server/log';
// nosemgrep: christex.scs.rule1.no-db-in-routes -- ADR-0028 data layer
import { prisma } from '@/prisma';
import { csvUpload, str2ab } from '@/utils/cloudinary';
import { safeStringify } from '@/utils/safeStringify';
import { getURL } from '@/utils/validUrl';

import { type NextApiRequestWithSponsor } from '@/features/auth/types';
import { withSponsorAuth } from '@/features/auth/utils/withSponsorAuth';

async function handler(req: NextApiRequestWithSponsor, res: NextApiResponse) {
  const userId = req.userId;

  try {
    logger.debug('Fetching user details with optimized query');

    const localTalentSelect = {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      skills: true,
      telegram: true,
      twitter: true,
      website: true,
      discord: true,
      username: true,
      photo: true,
      bio: true,
      community: true,
      interests: true,
      createdAt: true,
      Submission: {
        select: {
          isWinner: true,
          rewardInUSD: true,
          listing: {
            select: {
              isWinnersAnnounced: true,
            },
          },
        },
      },
    } satisfies Prisma.UserSelect;

    const BATCH_SIZE = 10000;
    const localTalent: Prisma.UserGetPayload<{
      select: typeof localTalentSelect;
    }>[] = [];
    let cursor: string | undefined = undefined;

    while (true) {
      const batch: Prisma.UserGetPayload<{
        select: typeof localTalentSelect;
      }>[] = await prisma.user.findMany({
        where: { isTalentFilled: true, isBlocked: false },
        select: localTalentSelect,
        take: BATCH_SIZE,
        ...(cursor && { skip: 1, cursor: { id: cursor } }),
        orderBy: { id: 'asc' },
      });

      localTalent.push(...batch);

      if (batch.length < BATCH_SIZE) {
        break;
      }

      cursor = batch[batch.length - 1]!.id;
    }

    const talentWithStats = localTalent.map((talent) => {
      const totalSubmissions = talent.Submission.length;
      const wins = talent.Submission.filter(
        (s) => s.isWinner && s.listing.isWinnersAnnounced,
      ).length;

      const totalEarnings = talent.Submission.filter(
        (s) => s.isWinner && s.listing.isWinnersAnnounced,
      ).reduce((sum, submission) => sum + (submission.rewardInUSD || 0), 0);

      return { ...talent, totalSubmissions, wins, totalEarnings };
    });

    const rankedTalent = talentWithStats
      .sort((a, b) => b.totalEarnings - a.totalEarnings)
      .map((talent, index) => ({
        ...talent,
        rank: index + 1,
      }));

    logger.debug('Transforming users to JSON format for CSV export');
    const finalJson = rankedTalent.map((user) => {
      const parentSkills = (user?.skills as Skills)?.map(
        (skill: any) => skill.skills,
      );
      const subSkills = (user?.skills as Skills)?.flatMap(
        (skill: any) => skill.subskills,
      );
      const communities = JSON.parse(user?.community || '[]');
      const interests = JSON.parse(user?.interests || '[]');

      return {
        Rank: user.rank,
        Name: `${user.firstName} ${user.lastName}`,
        'Email ID': user.email,
        'Profile Link': `${getURL()}earn/t/${user.username}`,
        Wins: user.wins,
        Submissions: user.totalSubmissions,
        'Total Earnings': `$${user.totalEarnings.toLocaleString('en-us', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`,
        Bio: user.bio,
        Skills: parentSkills.length > 0 ? parentSkills.join(', ') : '-',
        Subkills: subSkills.length > 0 ? subSkills.join(', ') : '-',
        Interests: interests.length > 0 ? interests.join(', ') : '-',
        Communities: communities.length > 0 ? communities.join(', ') : '-',
      };
    });

    logger.debug('Converting JSON to CSV');
    const csv = Papa.unparse(finalJson);
    const fileName = `local-profiles-${Date.now()}`;
    const file = str2ab(csv, fileName);

    logger.debug('Uploading CSV to Cloudinary');
    const cloudinaryDetails = await csvUpload(file, fileName, 'local-profiles');

    logger.info('CSV export successful for local profiles');
    return res.status(200).json({
      url: cloudinaryDetails?.secure_url || cloudinaryDetails?.url,
    });
  } catch (error: any) {
    logger.error(
      `User ${userId} unable to download CSV: ${safeStringify(error)}`,
    );
    return res.status(500).json(internalErrorBody(error));
  }
}

export default withSponsorAuth(handler);
