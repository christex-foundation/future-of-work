import { BountyType } from '@/prisma/enums';

type LiveListingType = BountyType | { in: Array<'bounty' | 'project'> };

/**
 * Live listing queries accept bounty and project. Any other requested type
 * uses that default.
 */
export function liveListingType(
  requested: string | readonly string[] | undefined,
): LiveListingType {
  const value = Array.isArray(requested) ? requested[0] : requested;
  if (value === 'bounty' || value === 'project') return value;
  return { in: ['bounty', 'project'] };
}

/**
 * A draft may keep a row that already has the removed type. It may not
 * create one, or switch another listing to that type.
 */
export function draftTypeIsRejected(
  requested: string | undefined,
  existing: string | undefined,
): boolean {
  return (
    requested === BountyType.hackathon && existing !== BountyType.hackathon
  );
}
