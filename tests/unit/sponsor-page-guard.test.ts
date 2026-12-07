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

const state = vi.hoisted(() => ({
  privyDid: null as string | null,
  user: null as UserRow | null,
  membership: false,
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
      findUnique: async () => (state.membership ? { userId: 'user-1' } : null),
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
    state.membership = false;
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
    state.membership = false;
    const ctx = context();
    const result = await withSponsorGssp()(ctx);
    expect(ctx.res.statusCode).toBe(403);
    expect(result).toEqual({ notFound: true });
  });

  it('renders props when the user has a sponsor membership', async () => {
    state.privyDid = 'did:privy:alice';
    state.user = member;
    state.membership = true;
    const result = await withSponsorGssp(async () => ({
      props: { tab: 'all' },
    }))(context());
    expect(result).toEqual({ props: { tab: 'all' } });
  });

  it('is wired into every fail-open sponsor dashboard page', () => {
    for (const file of dashboardPages) {
      const source = readFileSync(path.join(repoRoot, file), 'utf8');
      expect(source.includes('withSponsorGssp('), file).toBe(true);
    }
  });
});
