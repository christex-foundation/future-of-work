import type { NextApiRequest, NextApiResponse } from 'next';

import { internalErrorBody } from '@/lib/server/api-error';
import { anyParentSkillExists } from '@/lib/server/data/json-filters';
import logger from '@/lib/server/log';
// nosemgrep: christex.scs.rule1.no-db-in-routes -- ADR-0028 data layer
import { prisma } from '@/prisma';
import { status as Status } from '@/prisma/enums';
// nosemgrep: christex.scs.rule1.no-db-in-routes -- ADR-0028 data layer
import { empty, join, raw, sql } from '@/prisma/internal/prismaNamespace';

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
    statusQuery.push(sql`b."deadline" > CURRENT_TIMESTAMP`);
  }
  if (statusList.includes(Status.REVIEW)) {
    statusQuery.push(
      sql`b."deadline" <= CURRENT_TIMESTAMP AND b."is_winners_announced" = false`,
    );
  }
  if (statusList.includes(Status.CLOSED)) {
    statusQuery.push(sql`b."is_winners_announced" = true`);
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
    if (user?.location) {
      const matchedRegion = getCombinedRegion(user.location);
      if (matchedRegion?.name) {
        userRegion = [
          matchedRegion.name,
          'Global',
          ...(filterRegionCountry(matchedRegion, user.location)?.country || []),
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

  const skillsFilter = skillsFlattened.length
    ? sql`AND ${anyParentSkillExists(raw('b."skills"'), skillsFlattened)}`
    : empty;

  const regionFilter = userRegion?.length
    ? sql`AND (b."region" IN (${join(userRegion.map((region) => sql`${region}::text`))}) OR b."region" = 'Global')`
    : empty;

  const words = query
    .split(/\s+/)
    .map((c) => c.trim())
    .filter((c) => c !== '');

  const combinedWordClause =
    words.length > 0
      ? join(
          words.map(
            (word) =>
              sql`(b."title" ILIKE '%' || ${word}::text || '%' OR s."name" ILIKE '%' || ${word}::text || '%')`,
          ),
          ' AND ',
        )
      : sql`TRUE`;

  const statusFilter =
    statusQuery.length > 0 ? sql`AND (${join(statusQuery, ' OR ')})` : empty;

  try {
    logger.debug(`Executing bounties table countQuery`);
    const bountiesCount = await prisma.$queryRaw<[{ totalCount: bigint }]>`
      SELECT COUNT(*)::int as "totalCount"
      FROM (
        SELECT DISTINCT b."id"
        FROM "bounties" b
        JOIN "sponsors" s ON b."sponsor_id" = s."id"
        WHERE b."is_published" = true
          AND b."is_private" = false
          AND (${combinedWordClause})
          ${statusFilter}
          ${skillsFilter}
          ${regionFilter}
      ) as subquery
    `;

    logger.debug(`Executing bounties table sqlQuery`);
    let bounties = await prisma.$queryRaw<ListingSearch[]>`
      SELECT b."id",
        b."status",
        b."reward_amount" as "rewardAmount",
        b."deadline",
        b."type",
        jsonb_build_object('name', s."name", 'logo', s."logo", 'isVerified', s."is_verified", 'slug', s."slug") as sponsor,
        b."title",
        b."token",
        b."slug",
        b."is_winners_announced" as "isWinnersAnnounced",
        b."description",
        b."compensation_type" as "compensationType",
        b."min_reward_ask" as "minRewardAsk",
        b."max_reward_ask" as "maxRewardAsk",
        b."updated_at" as "updatedAt",
        b."winners_announced_at" as "winnersAnnouncedAt",
        b."is_featured" as "isFeatured",
        jsonb_build_object(
          'Comments',
          (
            SELECT COUNT(*)::int
            FROM "comment" c
            WHERE c."ref_id" = b."id"
              AND c."is_active" = true
              AND c."is_archived" = false
              AND c."reply_to_id" IS NULL
              AND c."type" != 'SUBMISSION'
          )
        ) AS "_count"
      FROM "bounties" b
      JOIN "sponsors" s ON b."sponsor_id" = s."id"
      WHERE b."is_published" = true
        AND b."is_private" = false
        AND (${combinedWordClause})
        ${statusFilter}
        ${skillsFilter}
        ${regionFilter}
      ORDER BY
        CASE
          WHEN b."is_featured" = true AND b."deadline" >= CURRENT_TIMESTAMP THEN 1
          ELSE 2
        END,
        CASE
          WHEN b."deadline" >= CURRENT_TIMESTAMP THEN 1
          ELSE 2
        END,
        CASE
          WHEN b."deadline" >= CURRENT_TIMESTAMP THEN b."deadline"
          ELSE NULL
        END ASC,
        CASE
          WHEN b."deadline" < CURRENT_TIMESTAMP THEN b."deadline"
          ELSE NULL
        END DESC,
        b."updated_at" DESC, b."id"
      LIMIT ${Number(bountiesLimit)}::int
      OFFSET ${bountiesOffset ? Number(bountiesOffset) : 0}::int
    `;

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
    res.status(500).json(internalErrorBody(err));
  }
}
