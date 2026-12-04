import { type NextApiRequest, type NextApiResponse } from 'next';

import {
  type ParentSkills,
  type Skills,
  type SubSkillsType,
} from '@/interface/skills';
import logger from '@/lib/server/log';
import { prisma } from '@/prisma';
import { type BountyType } from '@/prisma/enums';
import {
  anyParentSkillExists,
  anySubskillExists,
  skillsColumn,
} from '@/lib/server/data/json-filters';
import { empty, join, raw, sql } from '@/prisma/internal/prismaNamespace';
import { safeStringify } from '@/utils/safeStringify';

import { getPrivyToken } from '@/features/auth/utils/getPrivyToken';
import { getUserRegion } from '@/features/search/utils/userRegionSearch';

export default async function relatedListings(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  const params = req.query;
  const listingId = params.listingId as string;
  const take = params.take ? parseInt(params.take as string, 10) : 5;
  logger.debug(`Request query: ${safeStringify(req.query)}`);

  try {
    const privyDid = await getPrivyToken(req);
    let userRegion;

    if (privyDid) {
      const user = await prisma.user.findFirst({
        where: { privyDid },
        select: { id: true, location: true, isBlocked: true },
      });

      if (user?.isBlocked) {
        logger.warn(
          `Blocked user attempted related-listings lookup: ${user.id}`,
        );
        return res.status(403).json({ error: 'User is blocked' });
      }

      userRegion = getUserRegion(user?.location) ?? undefined;
    }

    const listing = await prisma.bounties.findUnique({
      where: { id: listingId },
      select: { skills: true, type: true },
    });

    if (!listing) {
      return res.status(404).json({ error: 'Listing not found' });
    }

    const listingSkills = (listing.skills as Skills) ?? [];
    if (listingSkills.length === 0) {
      return res.status(200).json([]);
    }

    const devSkills = ['Frontend', 'Backend', 'Blockchain', 'Mobile'];
    const isDevListing = listingSkills.some((skill) =>
      devSkills.includes(skill.skills),
    );

    let relatedListings;

    if (isDevListing) {
      const subskills = listingSkills.flatMap((skill) => skill.subskills);
      relatedListings = await findRelatedListings(
        listingId,
        subskills,
        take,
        true,
        listing.type,
        userRegion,
      );
    } else {
      const mainSkills = listingSkills.map((skill) => skill.skills);
      relatedListings = await findRelatedListings(
        listingId,
        mainSkills,
        take,
        false,
        listing.type,
        userRegion,
      );
    }

    res
      .status(200)
      .json(
        JSON.parse(
          JSON.stringify(relatedListings, (_, value) =>
            typeof value === 'bigint' ? value.toString() : value,
          ),
        ),
      );
  } catch (error) {
    logger.error(`Error in relatedListings: ${safeStringify(error)}`);
    res.status(500).json({ error: 'Internal server error' });
  }
}

async function findRelatedListings(
  listingId: string,
  skills: (SubSkillsType | ParentSkills)[],
  take: number,
  isDevListing: boolean,
  type: BountyType,
  userRegion?: readonly string[],
) {
  const matchingField = isDevListing ? 'matchingSubskills' : 'matchingSkills';

  const skillQuery =
    skills.length > 0
      ? isDevListing
        ? anySubskillExists(skillsColumn, skills)
        : anyParentSkillExists(skillsColumn, skills)
      : sql`TRUE`;

  const regionFilter = userRegion?.length
    ? sql`AND b."region" IN (${join(userRegion.map((region) => sql`${region}::text`))})`
    : empty;

  return await prisma.$queryRaw`
    SELECT
      b."id",
      b."rewardAmount",
      b."deadline",
      b."type",
      b."title",
      b."token",
      b."winnersAnnouncedAt",
      b."slug",
      b."isWinnersAnnounced",
      b."isFeatured",
      b."compensationType",
      b."minRewardAsk",
      b."maxRewardAsk",
      b."status",
      (
        SELECT COUNT(*)::int
        FROM "Comment" c
        WHERE c."refId" = b."id"
          AND c."isActive" = true
          AND c."isArchived" = false
          AND c."replyToId" IS NULL
          AND c."type" != 'SUBMISSION'
      ) as "_count_Comments",
      jsonb_build_object(
        'name', s."name",
        'slug', s."slug",
        'logo', s."logo",
        'isVerified', s."isVerified"
      ) as sponsor,
      SUM(
        CASE
          WHEN ${skillQuery} THEN 1
          ELSE 0
        END
      )::int as ${raw(`"${matchingField}"`)}
    FROM "Bounties" b
    LEFT JOIN "Sponsors" s ON b."sponsorId" = s."id"
    WHERE b."id" != ${listingId}::text
      AND b."isPrivate" = false
      AND b."isPublished" = true
      AND b."isActive" = true
      AND b."status" = 'OPEN'
      AND b."isWinnersAnnounced" = false
      AND b."deadline" > NOW()
      AND b."type" = ${type}::"BountyType"
      ${regionFilter}
      AND ${skillQuery}
    GROUP BY b."id", s."name", s."slug", s."logo", s."isVerified"
    ORDER BY b."deadline" ASC, ${raw(`"${matchingField}"`)} DESC
    LIMIT ${take}::int
  `;
}
