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

async function oldestMembership(
  userId: string,
): Promise<{ readonly sponsorId: string } | null> {
  return prisma.userSponsors.findFirst({
    where: { userId },
    orderBy: { createdAt: 'asc' },
    select: { sponsorId: true },
  });
}

/**
 * Resolves the sponsor the user may act as. `currentSponsorId` wins when
 * it is a `user_sponsors` row (GOD may use it without a row). When it is
 * null, falls back to the oldest membership. Never returns a sponsor the
 * user is not a member of, except GOD's selected sponsor.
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

  if (user.role === 'GOD' && user.currentSponsorId) {
    return access(user, user.currentSponsorId);
  }

  if (user.currentSponsorId) {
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

  const fallback = await oldestMembership(user.id);
  if (!fallback) {
    return { ok: false, reason: 'no_sponsor' };
  }
  return access(user, fallback.sponsorId);
}
