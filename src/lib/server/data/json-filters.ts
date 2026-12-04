import { prisma } from '@/prisma';
import { join, raw, sql } from '@/prisma/internal/prismaNamespace';

type Sql = ReturnType<typeof sql>;

/**
 * Parent-skill match on a jsonb skills column.
 * Shape: `[{ "skills": "Frontend", "subskills": [...] }, ...]`.
 */
export function parentSkillExists(column: Sql, skill: string): Sql {
  return sql`jsonb_path_exists(${column}, '$[*] ? (@.skills == $s)', jsonb_build_object('s', ${skill}::text))`;
}

/**
 * Subskill match on a jsonb skills column.
 * Shape: `[{ "skills": "Frontend", "subskills": ["React", ...] }, ...]`.
 */
export function subskillExists(column: Sql, subskill: string): Sql {
  return sql`jsonb_path_exists(${column}, '$[*].subskills[*] ? (@ == $s)', jsonb_build_object('s', ${subskill}::text))`;
}

export function anyParentSkillExists(
  column: Sql,
  skills: readonly string[],
): Sql {
  if (skills.length === 0) {
    return sql`FALSE`;
  }
  return sql`(${join(
    skills.map((skill) => parentSkillExists(column, skill)),
    ' OR ',
  )})`;
}

export function anySubskillExists(
  column: Sql,
  subskills: readonly string[],
): Sql {
  if (subskills.length === 0) {
    return sql`FALSE`;
  }
  return sql`(${join(
    subskills.map((subskill) => subskillExists(column, subskill)),
    ' OR ',
  )})`;
}

export const skillsColumn = raw('"skills"');

export async function listingIdsWithParentSkills(
  skills: readonly string[],
): Promise<string[]> {
  if (skills.length === 0) {
    return [];
  }
  const rows = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "bounties"
    WHERE ${anyParentSkillExists(skillsColumn, skills)}
  `;
  return rows.map((row) => row.id);
}

export async function listingIdsWithSubskills(
  subskills: readonly string[],
): Promise<string[]> {
  if (subskills.length === 0) {
    return [];
  }
  const rows = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "bounties"
    WHERE ${anySubskillExists(skillsColumn, subskills)}
  `;
  return rows.map((row) => row.id);
}

export async function userIdsWithParentSkills(
  skills: readonly string[],
): Promise<string[]> {
  if (skills.length === 0) {
    return [];
  }
  const rows = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "user"
    WHERE ${anyParentSkillExists(skillsColumn, skills)}
  `;
  return rows.map((row) => row.id);
}

export async function userIdsWithSubskills(
  subskills: readonly string[],
): Promise<string[]> {
  if (subskills.length === 0) {
    return [];
  }
  const rows = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "user"
    WHERE ${anySubskillExists(skillsColumn, subskills)}
  `;
  return rows.map((row) => row.id);
}

export async function submissionIdsWithPaymentTx(
  txIds: readonly string[],
): Promise<string[]> {
  if (txIds.length === 0) {
    return [];
  }
  const rows = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "submission"
    WHERE ${join(
      txIds.map(
        (txId) =>
          sql`jsonb_path_exists("payment_details", '$[*] ? (@.txId == $t)', jsonb_build_object('t', ${txId}::text))`,
      ),
      ' OR ',
    )}
  `;
  return rows.map((row) => row.id);
}
