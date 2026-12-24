// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { GetServerSidePropsContext } from 'next';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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
  },
}));

import { withSponsorGssp } from '@/features/auth/utils/require-sponsor-page';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);

const dashboardPages = [
  'src/pages/earn/dashboard/faq.tsx',
  'src/pages/earn/dashboard/listings/index.tsx',
  'src/pages/earn/dashboard/listings/[slug]/duplicate.tsx',
  'src/pages/earn/dashboard/listings/[slug]/edit.tsx',
  'src/pages/earn/dashboard/listings/[slug]/submissions.tsx',
  'src/pages/earn/dashboard/local-profiles/index.tsx',
  'src/pages/earn/dashboard/new.tsx',
  'src/pages/earn/dashboard/sponsor/edit.tsx',
  'src/pages/earn/dashboard/team-settings/index.tsx',
] as const;

function context(): GetServerSidePropsContext {
  return {
    req: { headers: {}, cookies: {} },
    res: { statusCode: 200 },
    query: {},
    resolvedUrl: '/earn/dashboard/faq',
  } as unknown as GetServerSidePropsContext;
}

const member: UserRow = {
  id: 'user-1',
  role: 'USER',
  isBlocked: false,
  currentSponsorId: 'sponsor-1',
};

describe('withSponsorGssp', () => {
  beforeEach(() => {
    state.privyDid = null;
    state.user = null;
    state.memberships = [];
  });

  it('redirects to sign-in when the session is missing', async () => {
    const result = await withSponsorGssp()(context());
    expect(result).toEqual({
      redirect: { destination: '/earn/signin', permanent: false },
    });
  });

  it('returns 403 when the user is not a sponsor member', async () => {
    state.privyDid = 'did:privy:alice';
    state.user = member;
    const ctx = context();
    const result = await withSponsorGssp()(ctx);
    expect(ctx.res.statusCode).toBe(403);
    expect(result).toEqual({ notFound: true });
  });

  it('renders props when the user has a sponsor membership', async () => {
    state.privyDid = 'did:privy:alice';
    state.user = member;
    state.memberships = [{ userId: 'user-1', sponsorId: 'sponsor-1' }];
    const result = await withSponsorGssp(async () => ({
      props: { tab: 'all' },
    }))(context());
    expect(result).toEqual({ props: { tab: 'all' } });
  });

  it('[AC:#242/I242-8] returns 403 when currentSponsorId is null even if user_sponsors has a row', async () => {
    state.privyDid = 'did:privy:alice';
    state.user = { ...member, currentSponsorId: null };
    state.memberships = [{ userId: 'user-1', sponsorId: 'sponsor-1' }];
    const ctx = context();
    const result = await withSponsorGssp()(ctx);
    expect(ctx.res.statusCode).toBe(403);
    expect(result).toEqual({ notFound: true });
  });

  it('is wired into every fail-open sponsor dashboard page', () => {
    for (const file of dashboardPages) {
      const source = readFileSync(path.join(repoRoot, file), 'utf8');
      expect(source.includes('withSponsorGssp('), file).toBe(true);
    }
  });
});
