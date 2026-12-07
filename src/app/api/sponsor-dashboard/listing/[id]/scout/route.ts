import dayjs from 'dayjs';
import { headers } from 'next/headers';
import { NextResponse } from 'next/server';

import { internalErrorBody } from '@/lib/server/api-error';
import {
  parentSkillExists,
  subskillExists,
} from '@/lib/server/data/json-filters';
import logger from '@/lib/server/log';
// nosemgrep: christex.scs.rule1.no-db-in-routes -- ADR-0028 data layer
import { prisma } from '@/prisma';
// nosemgrep: christex.scs.rule1.no-db-in-routes -- ADR-0028 data layer
import {
  Decimal,
  empty,
  join,
  raw,
  sql,
} from '@/prisma/internal/prismaNamespace';
import { safeStringify } from '@/utils/safeStringify';

import { validateSession } from '@/features/auth/utils/getSponsorSession';

function flattenSubSkills(skillsArray: any[]): string[] {
  const flattenedSubSkills: string[] = [];

  for (const skillObj of skillsArray) {
    flattenedSubSkills.push(...skillObj.subskills);
  }

  return flattenedSubSkills;
}

function flattenSkills(skillsArray: any[]): string[] {
  const flattenedSubSkills: string[] = [];

  for (const skillObj of skillsArray) {
    flattenedSubSkills.push(skillObj.skills);
  }

  return flattenedSubSkills;
}

function filterInDevSkills(skills: string[]) {
  const devSkills = ['Frontend', 'Backend', 'Blockchain', 'Mobile'];
  return skills.filter((s) => devSkills.includes(s));
}

type Sql = ReturnType<typeof sql>;

function skillColumn(alias: string): Sql {
  return raw(`"${alias}"."skills"`);
}

function powColumn(alias: string, column: 'skills' | 'subSkills'): Sql {
  const mapped = column === 'subSkills' ? 'sub_skills' : column;
  return raw(`"${alias}"."${mapped}"`);
}

function subskillPreds(subskills: string[], alias: string): Sql[] {
  const column = skillColumn(alias);
  return subskills.map((subskill) => subskillExists(column, subskill));
}

function skillPreds(skills: string[], alias: string): Sql[] {
  const column = skillColumn(alias);
  return skills.map((skill) => parentSkillExists(column, skill));
}

function orPreds(preds: Sql[]): Sql {
  if (preds.length === 0) {
    return sql`FALSE`;
  }
  return sql`(${join(preds, ' OR ')})`;
}

function sumMatchCases(preds: Sql[], asName: string): Sql {
  if (preds.length === 0) {
    return sql`SUM(0)::int AS ${raw(`"${asName}"`)}`;
  }
  return sql`SUM(${join(
    preds.map((pred) => sql`(CASE WHEN ${pred} THEN 1 ELSE 0 END)`),
    ' + ',
  )})::int AS ${raw(`"${asName}"`)}`;
}

function powLikePreds(
  values: string[],
  alias: string,
  column: 'skills' | 'subSkills',
): Sql[] {
  return values.map(
    (value) =>
      sql`${powColumn(alias, column)}::text ILIKE '%' || ${value}::text || '%'`,
  );
}

function matchedSkillsArrayExpr(
  subskills: string[],
  skills: string[],
  alias: string,
): Sql {
  const aggregated = raw(`(array_agg("${alias}"."skills"))[1]`);
  const parts = [
    ...subskills.map(
      (subskill) =>
        sql`CASE WHEN ${subskillExists(aggregated, subskill)} THEN ${subskill}::text ELSE NULL END`,
    ),
    ...skills.map(
      (skill) =>
        sql`CASE WHEN ${parentSkillExists(aggregated, skill)} THEN ${skill}::text ELSE NULL END`,
    ),
  ];
  if (parts.length === 0) {
    return sql`jsonb_build_array() AS "matchedSkillsArray"`;
  }
  return sql`jsonb_build_array(${join(parts)}) AS "matchedSkillsArray"`;
}

// nosemgrep: christex.scs.rule1.deny-by-default -- session via getUserSession/validateSession; requireAuth later
export async function GET(
  _: Request,
  props: { params: Promise<{ id: string }> },
) {
  const { id } = await props.params;
  const LIMIT = 10;

  logger.debug(`Request for scout generation with ID: ${id}`);

  try {
    const sessionResult = await validateSession(await headers());
    if ('error' in sessionResult) {
      return sessionResult.error;
    }
    const { userId } = sessionResult.session;

    logger.debug(`Fetching bounty with ID: ${id}`);
    const scoutBounty = await prisma.bounties.findFirst({
      where: {
        id,
      },
    });
    if (scoutBounty === null) {
      logger.warn(`Bounty with ID: ${id} not found`);
      return NextResponse.json({ error: 'Bounty Not Found' }, { status: 404 });
    }

    logger.debug(`Fetching user details for user ID: ${userId}`);
    const user = await prisma.user.findUnique({
      where: {
        id: userId,
      },
    });
    if (scoutBounty?.sponsorId !== user?.currentSponsorId) {
      logger.warn(
        `User ID: ${userId} is not authorized to generate scouts for bounty ID: ${id}`,
      );
      return NextResponse.json(
        { error: `Bounty doesn't belong to requesting sponsor` },
        { status: 403 },
      );
    }

    if ((scoutBounty.skills as any)?.[0].subskills === null) {
      logger.warn('Bounty has no skills');
      return NextResponse.json(
        { error: 'Bounty has No skills' },
        { status: 404 },
      );
    }

    const subskills = flattenSubSkills(scoutBounty.skills as any);
    const devSkills = filterInDevSkills(
      flattenSkills(scoutBounty.skills as any),
    );
    const region = scoutBounty.region.toString();

    logger.debug('Fetching previous scouts');
    const prevScouts = await prisma.scouts.findMany({
      where: {
        listingId: id,
      },
      orderBy: {
        score: 'desc',
      },
      include: {
        user: true,
      },
    });

    if (prevScouts[0]) {
      const createdAtDayjs = dayjs(prevScouts[0].createdAt);
      const nowDayjs = dayjs(new Date());
      const hourDiff = nowDayjs.diff(createdAtDayjs, 'hour');
      if (hourDiff <= 6) {
        logger.info(
          'Returning previous scouts as they were generated within the last 6 hours',
        );
        return NextResponse.json(prevScouts, { status: 200 });
      }
    }

    if (prevScouts.length > 0) {
      logger.debug('Deleting previous scouts');
      await prisma.scouts.deleteMany({
        where: {
          listingId: id,
        },
      });
    }

    const listingSkillMatch = orPreds([
      ...subskillPreds(subskills, 'bs'),
      ...skillPreds(devSkills, 'bs'),
    ]);
    const regionFilter =
      region !== 'Global'
        ? sql`AND "u"."location" ILIKE '%' || ${region}::text || '%'`
        : empty;

    const userWithMatchingSubmissionsQuery = (
      sumMatchingSkills: boolean = false,
      arrayMatchingSkills: boolean = false,
    ): Sql => {
      const extraSelect = [
        ...(sumMatchingSkills
          ? [
              sql`, ${sumMatchCases(subskillPreds(subskills, 'bs'), 'matchingSubSkills')}`,
              sql`, ${sumMatchCases(skillPreds(devSkills, 'bs'), 'matchingSkills')}`,
            ]
          : []),
        ...(arrayMatchingSkills
          ? [sql`, ${matchedSkillsArrayExpr(subskills, devSkills, 'bs')}`]
          : []),
      ];
      return sql`
        SELECT
          "u"."id" as "user_id",
          SUM(s."reward_in_usd")::float8 as "dollars_earned"
          ${extraSelect.length > 0 ? join(extraSelect, '') : empty}
        FROM "user" u
        LEFT JOIN "submission" s ON s."user_id" = u."id"
        LEFT JOIN "bounties" bs ON s."listing_id" = bs."id"
        LEFT JOIN "email_settings" es ON es."user_id" = u."id"
        WHERE s."is_winner" = true AND s."reward_in_usd" > 0
          AND es."category" = 'scoutInvite'
          AND ${listingSkillMatch}
          ${regionFilter}
        GROUP BY u."id"
      `;
    };

    const powPreds = [
      ...powLikePreds(subskills, 'p', 'subSkills'),
      ...powLikePreds(devSkills, 'p', 'skills'),
    ];

    const matchingSkillsPoWQuery = sql`
      SELECT
        u."id" as "user_id",
        ${sumMatchCases(powLikePreds(subskills, 'p', 'subSkills'), 'matchedProjectSubSkills')},
        ${sumMatchCases(powLikePreds(devSkills, 'p', 'skills'), 'matchedProjectSkills')},
        t1."dollars_earned"
      FROM "user" u
      LEFT JOIN "pow" p ON p."user_id" = u."id"
      LEFT JOIN "email_settings" es ON es."user_id" = u."id"
      LEFT JOIN (
        ${userWithMatchingSubmissionsQuery()}
      ) as t1 ON u."id" = t1."user_id"
      WHERE ${orPreds(powPreds)}
        AND t1."dollars_earned" > 0
        AND es."category" = 'scoutInvite'
      GROUP BY u."id", t1."dollars_earned"
    `;

    const minMaxSubmissionsQuery = sql`
      SELECT
        COALESCE(MAX(t."dollars_earned"), 0)::float8 as "maxDollarsEarned",
        COALESCE(MIN(t."dollars_earned"), 0)::float8 as "minDollarsEarned",
        COALESCE(MAX(t."matchingSubSkills"), 0)::int as "maxMatchingSubSkills",
        COALESCE(MIN(t."matchingSubSkills"), 0)::int as "minMatchingSubSkills",
        COALESCE(MAX(t."matchingSkills"), 0)::int as "maxMatchingSkills",
        COALESCE(MIN(t."matchingSkills"), 0)::int as "minMatchingSkills"
      FROM (
        ${userWithMatchingSubmissionsQuery(true)}
      ) as t
    `;

    const minMaxPowQuery = sql`
      SELECT
        MAX(t."matchedProjectSubSkills") as "maxMatchedProjectSubSkills",
        MIN(t."matchedProjectSubSkills") as "minMatchedProjectSubSkills",
        MAX(t."matchedProjectSkills") as "maxMatchedProjectSkills",
        MIN(t."matchedProjectSkills") as "minMatchedProjectSkills"
      FROM (
        ${matchingSkillsPoWQuery}
      ) as t
    `;

    const normalizeQuery = sql`
      SELECT
        u."id" as "user_id",
        t1."dollars_earned" as "dollars_earned",
        t3."maxDollarsEarned",
        t3."minDollarsEarned",
        (CASE
          WHEN (t3."maxDollarsEarned" - t3."minDollarsEarned") = 0 THEN 0
          ELSE (0.9 * (t1."dollars_earned" - t3."minDollarsEarned") / (t3."maxDollarsEarned" - t3."minDollarsEarned")) + 0.1
        END) AS "normalizedDollarsEarned",
        t1."matchingSubSkills",
        t3."maxMatchingSubSkills",
        t3."minMatchingSubSkills",
        (CASE
          WHEN (t3."maxMatchingSubSkills" - t3."minMatchingSubSkills") = 0 THEN 0
          ELSE (0.9 * (t1."matchingSubSkills" - t3."minMatchingSubSkills") / (t3."maxMatchingSubSkills" - t3."minMatchingSubSkills")) + 0.1
        END) AS "normalizedMatchingSubSkills",
        t1."matchingSkills",
        t3."maxMatchingSkills",
        t3."minMatchingSkills",
        (CASE
          WHEN (t3."maxMatchingSkills" - t3."minMatchingSkills") = 0 THEN 0
          ELSE (0.9 * (t1."matchingSkills" - t3."minMatchingSkills") / (t3."maxMatchingSkills" - t3."minMatchingSkills")) + 0.1
        END) AS "normalizedMatchingSkills",
        COALESCE(t2."matchedProjectSubSkills", 0) as "matchedProjectSubSkills",
        t4."maxMatchedProjectSubSkills",
        t4."minMatchedProjectSubSkills",
        (CASE
          WHEN (t4."maxMatchedProjectSubSkills" - t4."minMatchedProjectSubSkills") = 0 THEN 0
          ELSE COALESCE((0.9 * (t2."matchedProjectSubSkills" - t4."minMatchedProjectSubSkills") / (t4."maxMatchedProjectSubSkills" - t4."minMatchedProjectSubSkills")) + 0.1, 0)
        END) AS "normalizedMatchedProjectSubSkills",
        COALESCE(t2."matchedProjectSkills", 0) as "matchedProjectSkills",
        t4."maxMatchedProjectSkills",
        t4."minMatchedProjectSkills",
        (CASE
          WHEN (t4."maxMatchedProjectSkills" - t4."minMatchedProjectSkills") = 0 THEN 0
          ELSE COALESCE((0.9 * (t2."matchedProjectSkills" - t4."minMatchedProjectSkills") / (t4."maxMatchedProjectSkills" - t4."minMatchedProjectSkills")) + 0.1, 0)
        END) AS "normalizedMatchedProjectSkills",
        t1."matchedSkillsArray",
        u."st_recommended"
      FROM "user" u
      LEFT JOIN (
        ${userWithMatchingSubmissionsQuery(true, true)}
      ) t1 ON u."id" = t1."user_id"
      LEFT JOIN (
        ${matchingSkillsPoWQuery}
      ) t2 ON u."id" = t2."user_id"
      CROSS JOIN (
        ${minMaxSubmissionsQuery}
      ) t3
      CROSS JOIN (
        ${minMaxPowQuery}
      ) t4
    `;

    // COMBINATION OF NON DEV AND DEV LISTINGS (ALSO PURELY DEV LISTING)
    let weights: {
      isSql: boolean;
      name: string;
      weight: number;
      diffAccessor?: string;
    }[] = [
      {
        isSql: true,
        name: 'normalizedDollarsEarned',
        weight: 0.25,
      },
      {
        isSql: false,
        name: 'normalizedMatchingSubSkills',
        weight: 0.2,
      },
      {
        isSql: false,
        name: 'normalizedMatchingSkills',
        weight: 0.2,
      },
      {
        isSql: true,
        name: 'normalizedMatchedProjectSubSkills',
        weight: 0.05,
      },
      {
        isSql: true,
        name: 'stRecommended',
        diffAccessor: 'normalizedDollarsEarned',
        weight: 0.3,
      },
    ];

    // PURELY NON DEV LISTINGS
    if (devSkills.length === 0 && subskills.length > 0) {
      weights = [
        {
          isSql: true,
          name: 'normalizedDollarsEarned',
          weight: 0.25,
        },
        {
          isSql: false,
          name: 'normalizedMatchingSubSkills',
          weight: 0.4,
        },
        {
          isSql: true,
          name: 'normalizedMatchedProjectSubSkills',
          weight: 0.05,
        },
        {
          isSql: true,
          name: 'stRecommended',
          diffAccessor: 'normalizedDollarsEarned',
          weight: 0.3,
        },
      ];
    }

    const scoreParts = weights
      .filter((weight) => weight.isSql)
      .map((weight) => {
        if (weight.name === 'stRecommended') {
          const accessor = weight.diffAccessor ?? weight.name;
          return sql`(CASE WHEN t."st_recommended" = true THEN (t.${raw(`"${accessor}"`)} * ${weight.weight}::float8) ELSE 0 END)`;
        }
        return sql`(t.${raw(`"${weight.name}"`)} * ${weight.weight}::float8)`;
      });

    const insertQuery = sql`
      INSERT INTO "scouts" ("id", "user_id", "listing_id", "dollars_earned",
        "score", "skills", "invited", "created_at")
      SELECT
        gen_random_uuid()::text AS "id",
        t."user_id" as "user_id",
        ${scoutBounty.id}::text as "listing_id",
        t."dollars_earned" as "dollars_earned",
        (((${join(scoreParts, ' + ')}) * 5) + 5) AS "score",
        t."matchedSkillsArray" as "skills",
        false as "invited",
        CURRENT_TIMESTAMP AS "created_at"
      FROM (
        ${normalizeQuery}
      ) as t
      WHERE t."matchedSkillsArray" IS NOT NULL
      ORDER BY "score" desc
      LIMIT ${LIMIT}::int
      ON CONFLICT ("user_id", "listing_id") DO UPDATE SET
        "dollars_earned" = EXCLUDED."dollars_earned",
        "score" = EXCLUDED."score",
        "skills" = EXCLUDED."skills",
        "invited" = EXCLUDED."invited"
    `;

    logger.debug('Executing insert query for new scouts');
    await prisma.$executeRaw(insertQuery);

    if (prevScouts.length > 0) {
      const invitedScouts = prevScouts
        .filter((s) => s.invited)
        .map((s) => s.userId);

      if (invitedScouts.length > 0) {
        logger.debug('Updating invited status for previous scouts');
        await prisma.scouts.updateMany({
          where: {
            userId: {
              in: invitedScouts,
            },
            listingId: id,
          },
          data: {
            invited: true,
          },
        });
      }
    }

    logger.debug('Fetching new scouts after insert');
    const scouts = await prisma.scouts.findMany({
      where: {
        listingId: id,
      },
      orderBy: {
        score: 'desc',
      },
      include: {
        user: {
          select: {
            stRecommended: true,
            firstName: true,
            lastName: true,
            username: true,
            photo: true,
          },
        },
      },
    });

    scouts.forEach((scout) => {
      if (Array.isArray(scout.skills)) {
        const devSkills = filterInDevSkills(scout.skills as string[]);
        const subskills = (scout.skills as string[]).filter(
          (s) => !devSkills.includes(s),
        );
        scout.skills = [...new Set(devSkills.concat(subskills))];
      }
    });

    let maxSubskill = 0,
      minSubskill = 0,
      maxSkill = 0,
      minSkill = 0;
    scouts.forEach((scout) => {
      let totalSubskill = 0,
        totalSkill = 0;
      if (Array.isArray(scout.skills)) {
        totalSkill = filterInDevSkills(scout.skills as string[]).length;
        totalSubskill = scout.skills.length - totalSkill;
      }
      if (maxSubskill < totalSubskill) maxSubskill = totalSubskill;
      if (minSubskill > totalSubskill) minSubskill = totalSubskill;
      if (maxSkill < totalSkill) maxSkill = totalSkill;
      if (minSkill > totalSkill) minSkill = totalSkill;
    });

    scouts.forEach((scout) => {
      let totalSubskill = 0,
        totalSkill = 0;
      if (Array.isArray(scout.skills)) {
        totalSkill = filterInDevSkills(scout.skills as string[]).length;
        totalSubskill = scout.skills.length - totalSkill;
      }
      const normalizedSubskill =
        maxSubskill > 0
          ? ((0.9 * (totalSubskill - minSubskill)) /
              (maxSubskill - minSubskill) +
              0.1) *
            (weights.find((s) => s.name === 'normalizedMatchingSubSkills')
              ?.weight ?? 0)
          : 0;
      const normalizedSkill =
        maxSkill > 0
          ? ((0.9 * (totalSkill - minSkill)) / (maxSkill - minSkill) + 0.1) *
            (weights.find((s) => s.name === 'normalizedMatchingSkills')
              ?.weight ?? 0)
          : 0;
      const adjustmentScore = (normalizedSkill + normalizedSubskill) * 5;

      scout.score = Decimal.add(
        scout.score,
        new Decimal(adjustmentScore.toFixed(2)),
      );
    });

    scouts.sort((a, b) => b.score.toNumber() - a.score.toNumber());

    await prisma.$transaction(
      async (tsx) => {
        return await Promise.all(
          scouts.map(async (s) => {
            return await tsx.scouts.updateMany({
              where: {
                id: s.id,
              },
              data: {
                score: s.score,
                skills: s.skills ?? undefined,
              },
            });
          }),
        );
      },
      {
        timeout: 1000000,
        maxWait: 1000000,
      },
    );

    logger.info(`Successfully generated scouts for bounty ID: ${id}`);
    return NextResponse.json(scouts, { status: 200 });
  } catch (error: any) {
    logger.error(
      `Error occurred while generating scouts for bounty with id=${id}: ${safeStringify(error)}`,
    );
    return NextResponse.json(internalErrorBody(error), { status: 500 });
  }
}
