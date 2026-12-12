import { prisma } from '@/prisma';

import { isDeadlineOver } from './deadline';
import { getLocationCooldown } from './locationCooldown';
import { userRegionEligibilty } from './region';

/**
 * Expected business refusal from submission create/update.
 * Routes map this to `status` and `{ error }` instead of a 500.
 */
export class SubmissionRefusal extends Error {
  readonly status: number;
  readonly payload: { readonly error: unknown };

  constructor(status: number, error: unknown) {
    super(typeof error === 'string' ? error : JSON.stringify(error));
    this.name = 'SubmissionRefusal';
    this.status = status;
    this.payload = { error };
    Object.setPrototypeOf(this, SubmissionRefusal.prototype);
  }
}

function refuse(status: number, message: string): never {
  throw new SubmissionRefusal(status, message);
}

export async function validateSubmissionRequest(
  userId: string,
  listingId: string,
  options?: { actor?: 'user' | 'agent'; skipLocationCooldown?: boolean },
): Promise<{
  readonly user: NonNullable<
    Awaited<ReturnType<typeof prisma.user.findUnique>>
  >;
  readonly listing: NonNullable<
    Awaited<ReturnType<typeof prisma.bounties.findUnique>>
  >;
}> {
  const actor = options?.actor ?? 'user';
  const isAgent = actor === 'agent';

  const [user, listing] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId } }),
    prisma.bounties.findUnique({ where: { id: listingId } }),
  ]);

  if (!user) refuse(404, 'User not found');
  if (user.isBlocked) refuse(403, 'User is blocked');
  if (!listing) refuse(404, 'Listing not found');
  if (!listing.isActive) refuse(409, 'Listing not available');
  if (!listing.isPublished) refuse(409, 'Listing is not published');

  if (isAgent) {
    if (
      listing.agentAccess !== 'AGENT_ALLOWED' &&
      listing.agentAccess !== 'AGENT_ONLY'
    ) {
      refuse(403, 'Agents are not eligible for this listing');
    }
  } else if (listing.agentAccess === 'AGENT_ONLY') {
    refuse(403, 'Listing is restricted to agents');
  }

  if (!isAgent && !user.isTalentFilled)
    refuse(403, 'Unauthorized: Profile incomplete');
  if (
    !isAgent &&
    !userRegionEligibilty({
      region: listing.region,
      userLocation: user.location || '',
    })
  )
    refuse(403, 'Region not eligible');
  if (!isAgent && !options?.skipLocationCooldown) {
    const cooldown = getLocationCooldown({
      locationUpdatedAt: user.locationUpdatedAt,
      listingRegion: listing.region,
      userLocation: user.location,
    });
    if (cooldown.inCooldown) {
      refuse(403, 'Location cooldown active');
    }
  }
  if (isDeadlineOver(listing.deadline || '')) refuse(409, 'Submissions closed');

  return { user, listing };
}
