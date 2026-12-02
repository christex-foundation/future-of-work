import type { NextApiRequest, NextApiResponse } from 'next';

import logger from '@/lib/server/log';
import { prisma } from '@/prisma';
import { status as Status } from '@/prisma/enums';
import { getChapterRegions } from '@/utils/chapterRegion';

import { getPrivyToken } from '@/features/auth/utils/getPrivyToken';
import {
  filterRegionCountry,
  getCombinedRegion,
  getParentRegions,
} from '@/features/listings/utils/region';
import { type ListingSearch } from '@/features/search/types';

// GOTTA SAVE FROM SQL INJECTION
function checkInvalidItems(obj: object, arr: string[]): boolean {
  return arr.some((s) => !(s in obj));
}

function duplicateElements(array: string[], count: number) {
  return array.flatMap((item) => Array(count).fill(item));
}

const Skills = {
  DEVELOPMENT: 'DEVELOPMENT',
  DESIGN: 'DESIGN',
  CONTENT: 'CONTENT',
  OTHER: 'OTHER',
};

export default async function user(req: NextApiRequest, res: NextApiResponse) {
  const params = req.query;
  const query = (params.query as string).replace(
    /[^a-zA-Z0-9 _\-@#$.&*():+=]/g,
    ' ',
  );

  const bountiesLimit = (req.query.bountiesLimit as string) || 5;
  const bountiesOffset = (req.query.bountiesOffset as string) || null;

  let userRegion = req.query.userRegion
    ? (req.query.userRegion as string).split(',')
    : undefined;

  const status = req.query.status as string;
  let statusList: string[] = [];
  if (status) statusList = status.split(',');
  if (checkInvalidItems(Status, statusList))
    return res.status(400).send('query status is not valid');

  const statusQuery = [];
  if (statusList.includes(Status.OPEN)) {
    statusQuery.push('b.deadline > CURRENT_TIMESTAMP');
  }
  if (statusList.includes(Status.REVIEW)) {
    statusQuery.push(
      'b.deadline <= CURRENT_TIMESTAMP AND b.isWinnersAnnounced = 0',
    );
  }
  if (statusList.includes(Status.CLOSED)) {
    statusQuery.push('b.isWinnersAnnounced = 1');
  }

  const privyDid = await getPrivyToken(req);
  let user: {
    location: string | null;
    isBlocked: boolean;
  } | null = null;

  if (privyDid) {
    user = await prisma.user.findFirst({
      where: { privyDid },
      select: { location: true, isBlocked: true },
    });

    if (user?.isBlocked) {
      logger.warn('Blocked user attempted listing search');
      return res.status(403).json({ error: 'User is blocked' });
    }
  }

  if (privyDid && !userRegion) {
    const chapterRegions = await getChapterRegions();
    if (user?.location) {
      const matchedRegion = user.location
        ? getCombinedRegion(user.location, true, chapterRegions)
        : undefined;
      if (matchedRegion?.name) {
        userRegion = [
          matchedRegion.name,
          'Global',
          ...(filterRegionCountry(matchedRegion, user.location || '').country ||
            []),
          ...(getParentRegions(matchedRegion) || []),
        ];
      } else {
        userRegion = ['Global'];
      }
    }
  }

  const skills = req.query.skills as string;
  let skillList: string[] = [];
  if (skills) skillList = skills.split(',');
  if (checkInvalidItems(Skills, skillList))
    return res.status(400).send('query skills is not valid');

  const filterToSkillsMap: Record<string, string[]> = {
    DEVELOPMENT: ['Frontend', 'Backend', 'Blockchain', 'Mobile'],
    DESIGN: ['Design'],
    CONTENT: ['Content'],
    OTHER: ['Other', 'Growth', 'Community'],
  };

  const skillsFlattened = skillList.reduce((acc: string[], category) => {
    const categorySkills = filterToSkillsMap[category] || [];
    return acc.concat(categorySkills);
  }, []);

  const skillsQuery = skillsFlattened
    .map(
      () =>
        `JSON_CONTAINS(JSON_EXTRACT(b.skills, '$[*].skills'), JSON_QUOTE(?))`,
    )
    .join(' OR ');

  let regionFilter = '';
  if (userRegion?.length) {
    const placeholders = userRegion.map(() => '?').join(',');
    regionFilter = `AND (b.region IN (${placeholders}) OR b.region = 'Global')`;
  }

  const words = query
    .split(/\s+/)
    .map((c) => c.trim())
    .filter((c) => c !== '');
  const wordClauses: string[] = [];

  words.forEach(() => {
    const multiWordCondition = `(
b.title LIKE CONCAT('%', ?, '%') OR 
s.name LIKE CONCAT('%', ?, '%')
)`;
    wordClauses.push(multiWordCondition);
  });

  const hackathonQuery = `
  SELECT id
  FROM Hackathon
  WHERE name LIKE CONCAT('%', ?, '%')
  LIMIT 1
`;

  let hackathonId: string | null = null;
  const [hackathonResult] = await prisma.$queryRawUnsafe<
    [{ id: string } | undefined]
  >(hackathonQuery, query);

  if (hackathonResult) {
    hackathonId = hackathonResult.id;
  }

  const combinedWordClause =
    wordClauses.length > 0 ? wordClauses.join(' AND ') : '1=1';

  const hackathonIdQuery = 'b.hackathonId = ?';

  const bountiesCountQuery = `
    SELECT COUNT(*) as totalCount
    FROM (
    SELECT DISTINCT b.id
    FROM Bounties b
    JOIN Sponsors s ON b.sponsorId = s.id
    WHERE (1=1) AND (
    b.isPublished = 1 AND
    b.isPrivate = 0 AND
    (
      ${combinedWordClause} 
      ${hackathonId ? `OR ${hackathonIdQuery}` : ''}
    )
      ${statusQuery.length > 0 ? ` AND ( ${statusQuery.join(' OR ')} )` : ''} 
    ) ${skills ? ` AND (${skillsQuery})` : ''}
    ${regionFilter}
    ) as subquery;
    `;

  const bountiesQuery = `
    SELECT DISTINCT b.id, 
    b.status,
    b.rewardAmount, 
    b.deadline, 
    b.type, 
    JSON_OBJECT('name', s.name, 'logo', s.logo, 'isVerified', s.isVerified, 'slug', s.slug) as sponsor,
    b.title, 
    b.token, 
    b.slug, 
    b.isWinnersAnnounced, 
    b.description, 
    b.compensationType, 
    b.minRewardAsk, 
    b.maxRewardAsk,
    b.updatedAt,
    b.winnersAnnouncedAt,
    b.isFeatured,
            JSON_OBJECT(
                'Comments', 
                (
                    SELECT COUNT(*)
                    FROM Comment c
                    WHERE c.refId = b.id
                      AND c.isActive = TRUE
                      AND c.isArchived = FALSE
                      AND c.replyToId IS NULL
                      AND c.type != 'SUBMISSION'
                )
            ) AS _count
    FROM Bounties b
    JOIN Sponsors s ON b.sponsorId = s.id
    WHERE (1=1) AND (
    b.isPublished = 1 AND
    b.isPrivate = 0 AND
    (
      ${combinedWordClause}
      ${hackathonId ? `OR ${hackathonIdQuery}` : ''}
    )
      ${statusQuery.length > 0 ? ` AND ( ${statusQuery.join(' OR ')} )` : ''} 
    ) ${skills ? ` AND (${skillsQuery})` : ''}
    ${regionFilter}
    ORDER BY 
      CASE 
        WHEN b.isFeatured = 1 AND b.deadline >= CURRENT_TIMESTAMP THEN 1
        ELSE 2
      END,
      CASE 
        WHEN b.deadline >= CURRENT_TIMESTAMP THEN 1
        ELSE 2
      END,
      CASE 
        WHEN b.deadline >= CURRENT_TIMESTAMP THEN b.deadline
        ELSE NULL
      END ASC,
      CASE 
        WHEN b.deadline < CURRENT_TIMESTAMP THEN b.deadline
        ELSE NULL
      END DESC,
      b.updatedAt DESC, b.id
    LIMIT ? ${bountiesOffset ? `OFFSET ?` : ''}
    `;

  let bountiesValues: (string | number)[] = duplicateElements(words, 2);
  if (hackathonId) bountiesValues.push(hackathonId);
  if (skills) bountiesValues = bountiesValues.concat(skillsFlattened);
  if (userRegion?.length) {
    bountiesValues = bountiesValues.concat(userRegion);
  }

  try {
    logger.debug(
      `Executing bounties table countQuery with values: ${bountiesValues}`,
    );
    const bountiesCount = await prisma.$queryRawUnsafe<
      [{ totalCount: bigint }]
    >(bountiesCountQuery, ...bountiesValues);

    bountiesValues.push(Number(bountiesLimit));
    if (bountiesOffset) bountiesValues.push(Number(bountiesOffset));

    logger.debug(
      `Executing bounties table sqlQuery with values: ${bountiesValues}`,
    );
    let bounties = await prisma.$queryRawUnsafe<ListingSearch[]>(
      bountiesQuery,
      ...bountiesValues,
    );

    bounties = bounties.map((bounty) => ({
      ...bounty,
      searchType: 'listing' as const,
    }));

    res.status(200).json({
      results: bounties,
      count: bountiesCount[0].totalCount.toString(),
      bountiesCount: bounties.length,
    });
  } catch (err: any) {
    logger.error('Error fetching bounties:', err);
    res
      .status(500)
      .json({ error: 'Internal server error', details: err.message });
  }
}
