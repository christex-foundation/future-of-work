// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { prisma } from '@/prisma';

export type SponsorUser = {
  readonly id: string;
  readonly role: string;
  readonly isBlocked: boolean;
  readonly currentSponsorId: string | null;
};

export type ResolveSponsorAccessResult =
  | {
      readonly ok: true;
      readonly userId: string;
      readonly userSponsorId: string;
      readonly role: string;
    }
  | {
      readonly ok: false;
      readonly reason: 'missing' | 'blocked' | 'no_sponsor';
    };

function access(
  user: SponsorUser,
  userSponsorId: string,
): Extract<ResolveSponsorAccessResult, { ok: true }> {
  return {
    ok: true,
    userId: user.id,
    userSponsorId,
    role: user.role,
  };
}

/**
 * Resolves the sponsor the user may act as. Requires a non-null
 * `currentSponsorId`. GOD may use that selected sponsor without a
 * `user_sponsors` row. Everyone else must be a member of it. Never falls
 * back to a membership row when `currentSponsorId` is null.
 */
export async function resolveSponsorAccess(
  user: SponsorUser | null,
): Promise<ResolveSponsorAccessResult> {
  if (!user) {
    return { ok: false, reason: 'missing' };
  }
  if (user.isBlocked) {
    return { ok: false, reason: 'blocked' };
  }
  if (!user.currentSponsorId) {
    return { ok: false, reason: 'no_sponsor' };
  }

  if (user.role === 'GOD') {
    return access(user, user.currentSponsorId);
  }

  const membership = await prisma.userSponsors.findUnique({
    where: {
      userId_sponsorId: {
        userId: user.id,
        sponsorId: user.currentSponsorId,
      },
    },
    select: { sponsorId: true },
  });
  if (membership) {
    return access(user, membership.sponsorId);
  }
  return { ok: false, reason: 'no_sponsor' };
}
