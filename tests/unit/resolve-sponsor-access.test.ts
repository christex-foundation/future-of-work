// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
});

type Membership = {
  readonly userId: string;
  readonly sponsorId: string;
  readonly createdAt: Date;
};

const state = vi.hoisted(() => ({
  memberships: [] as Membership[],
}));

vi.mock('@/prisma', () => ({
  prisma: {
    userSponsors: {
      findUnique: async ({
        where,
      }: {
        where: { userId_sponsorId: { userId: string; sponsorId: string } };
      }) => {
        const row = state.memberships.find(
          (membership) =>
            membership.userId === where.userId_sponsorId.userId &&
            membership.sponsorId === where.userId_sponsorId.sponsorId,
        );
        return row ? { sponsorId: row.sponsorId } : null;
      },
    },
  },
}));

import { resolveSponsorAccess } from '@/features/auth/utils/resolve-sponsor-access';

const member = {
  id: 'user-1',
  role: 'USER',
  isBlocked: false,
  currentSponsorId: 'sponsor-alpha',
};

describe('resolveSponsorAccess', () => {
  beforeEach(() => {
    state.memberships = [];
  });

  it('returns missing when the user record is absent', async () => {
    await expect(resolveSponsorAccess(null)).resolves.toEqual({
      ok: false,
      reason: 'missing',
    });
  });

  it('returns blocked for a blocked user even with a membership', async () => {
    state.memberships = [
      {
        userId: 'user-1',
        sponsorId: 'sponsor-alpha',
        createdAt: new Date('2026-01-01'),
      },
    ];
    await expect(
      resolveSponsorAccess({ ...member, isBlocked: true }),
    ).resolves.toEqual({ ok: false, reason: 'blocked' });
  });

  it('uses currentSponsorId when the user is a member of that sponsor', async () => {
    state.memberships = [
      {
        userId: 'user-1',
        sponsorId: 'sponsor-beta',
        createdAt: new Date('2026-01-01'),
      },
      {
        userId: 'user-1',
        sponsorId: 'sponsor-alpha',
        createdAt: new Date('2026-02-01'),
      },
    ];
    await expect(resolveSponsorAccess(member)).resolves.toEqual({
      ok: true,
      userId: 'user-1',
      userSponsorId: 'sponsor-alpha',
      role: 'USER',
    });
  });

  it('[AC:#242/I242-8] refuses when currentSponsorId is null even if user_sponsors has a row', async () => {
    state.memberships = [
      {
        userId: 'user-1',
        sponsorId: 'sponsor-alpha',
        createdAt: new Date('2026-01-01'),
      },
    ];
    await expect(
      resolveSponsorAccess({ ...member, currentSponsorId: null }),
    ).resolves.toEqual({ ok: false, reason: 'no_sponsor' });
  });

  it('refuses a currentSponsorId the user is not a member of', async () => {
    state.memberships = [
      {
        userId: 'user-1',
        sponsorId: 'sponsor-beta',
        createdAt: new Date('2026-01-01'),
      },
    ];
    await expect(resolveSponsorAccess(member)).resolves.toEqual({
      ok: false,
      reason: 'no_sponsor',
    });
  });

  it('refuses when currentSponsorId is null and there is no membership', async () => {
    await expect(
      resolveSponsorAccess({ ...member, currentSponsorId: null }),
    ).resolves.toEqual({ ok: false, reason: 'no_sponsor' });
  });

  it('lets GOD use currentSponsorId without a membership row', async () => {
    await expect(
      resolveSponsorAccess({ ...member, role: 'GOD' }),
    ).resolves.toEqual({
      ok: true,
      userId: 'user-1',
      userSponsorId: 'sponsor-alpha',
      role: 'GOD',
    });
  });

  it('refuses GOD when currentSponsorId is null even with a membership', async () => {
    state.memberships = [
      {
        userId: 'user-1',
        sponsorId: 'sponsor-alpha',
        createdAt: new Date('2026-01-01'),
      },
    ];
    await expect(
      resolveSponsorAccess({
        ...member,
        role: 'GOD',
        currentSponsorId: null,
      }),
    ).resolves.toEqual({ ok: false, reason: 'no_sponsor' });
  });
});
