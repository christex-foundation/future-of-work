// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
});

type UserRow = {
  readonly id: string;
  readonly role: string;
  readonly isBlocked: boolean;
  readonly currentSponsorId: string | null;
};

type Membership = {
  readonly userId: string;
  readonly sponsorId: string;
};

const state = vi.hoisted(() => ({
  privyDid: null as string | null,
  user: null as UserRow | null,
  memberships: [] as Membership[],
}));

vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ getAll: () => [] }),
}));

vi.mock('@/features/auth/utils/getPrivyToken', () => ({
  getPrivyToken: async () => state.privyDid,
}));

vi.mock('@/prisma', () => ({
  prisma: {
    user: {
      findUnique: async () => state.user,
    },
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
      findFirst: async ({ where }: { where: { userId: string } }) => {
        const row = state.memberships.find(
          (membership) => membership.userId === where.userId,
        );
        return row ? { sponsorId: row.sponsorId } : null;
      },
    },
    bounties: {
      findFirst: async () => null,
      findMany: async () => [],
      count: async () => 0,
    },
    bountiesTemplates: {
      findFirst: async () => null,
    },
  },
}));

vi.mock(
  '@/features/listing-builder/components/Form/Boost/server-queries',
  () => ({
    getEmailEstimate: async () => 0,
  }),
);

import { GET as checkSlug } from '@/app/api/sponsor-dashboard/listing/check-slug/route';
import { POST as emailEstimate } from '@/app/api/sponsor-dashboard/listing/email-estimate/route';
import { POST as featuredPosts } from '@/app/api/sponsor-dashboard/listing/featured-posts/route';
import { GET as templateBySlug } from '@/app/api/sponsor-dashboard/templates/[slug]/route';

const member: UserRow = {
  id: 'user-1',
  role: 'USER',
  isBlocked: false,
  currentSponsorId: 'sponsor-1',
};

async function statusOf(run: () => Promise<Response>): Promise<number> {
  return (await run()).status;
}

describe('sponsor-dashboard APIs that were public', () => {
  beforeEach(() => {
    state.privyDid = null;
    state.user = null;
    state.memberships = [];
  });

  it('returns 401 without a session', async () => {
    expect(
      await statusOf(() =>
        checkSlug(
          new NextRequest(
            'http://localhost/api/sponsor-dashboard/listing/check-slug?slug=x',
          ),
        ),
      ),
    ).toBe(401);
    expect(
      await statusOf(() =>
        emailEstimate(
          new NextRequest(
            'http://localhost/api/sponsor-dashboard/listing/email-estimate',
            { method: 'POST', body: '{}' },
          ),
        ),
      ),
    ).toBe(401);
    expect(await statusOf(() => featuredPosts())).toBe(401);
    expect(
      await statusOf(() =>
        templateBySlug(
          new NextRequest(
            'http://localhost/api/sponsor-dashboard/templates/foo',
          ),
          {
            params: Promise.resolve({ slug: 'foo' }),
          },
        ),
      ),
    ).toBe(401);
  });

  it('returns 403 when the user has no sponsor membership', async () => {
    state.privyDid = 'did:privy:alice';
    state.user = {
      id: 'user-1',
      role: 'USER',
      isBlocked: false,
      currentSponsorId: null,
    };

    expect(
      await statusOf(() =>
        checkSlug(
          new NextRequest(
            'http://localhost/api/sponsor-dashboard/listing/check-slug?slug=x',
          ),
        ),
      ),
    ).toBe(403);
    expect(
      await statusOf(() =>
        emailEstimate(
          new NextRequest(
            'http://localhost/api/sponsor-dashboard/listing/email-estimate',
            { method: 'POST', body: '{}' },
          ),
        ),
      ),
    ).toBe(403);
    expect(await statusOf(() => featuredPosts())).toBe(403);
    expect(
      await statusOf(() =>
        templateBySlug(
          new NextRequest(
            'http://localhost/api/sponsor-dashboard/templates/foo',
          ),
          {
            params: Promise.resolve({ slug: 'foo' }),
          },
        ),
      ),
    ).toBe(403);
  });

  it('reaches the handler when the caller has a sponsor', async () => {
    state.privyDid = 'did:privy:alice';
    state.user = member;
    state.memberships = [{ userId: 'user-1', sponsorId: 'sponsor-1' }];

    const slug = await checkSlug(
      new NextRequest(
        'http://localhost/api/sponsor-dashboard/listing/check-slug?slug=x&check=true',
      ),
    );
    expect(slug.status).toBe(200);
  });

  it('[AC:#242/I242-8] reaches the handler when currentSponsorId is null but user_sponsors has a row', async () => {
    state.privyDid = 'did:privy:alice';
    state.user = { ...member, currentSponsorId: null };
    state.memberships = [{ userId: 'user-1', sponsorId: 'sponsor-1' }];

    const slug = await checkSlug(
      new NextRequest(
        'http://localhost/api/sponsor-dashboard/listing/check-slug?slug=x&check=true',
      ),
    );
    expect(slug.status).toBe(200);
  });
});
