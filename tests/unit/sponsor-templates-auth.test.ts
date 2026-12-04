import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
});

const state = vi.hoisted(() => ({
  signedIn: false,
}));

vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
}));

vi.mock('@/features/auth/utils/getSponsorSession', async () => {
  const { NextResponse: Response } = await import('next/server');
  return {
    validateSession: async () => {
      if (!state.signedIn) {
        return {
          error: Response.json({ error: 'Unauthorized' }, { status: 401 }),
        };
      }
      return {
        session: {
          userId: 'user-1',
          userSponsorId: 'sponsor-1',
          role: 'GOD',
        },
      };
    },
  };
});

vi.mock('@/prisma', () => ({
  prisma: {
    bountiesTemplates: {
      findMany: async () => [
        {
          id: 'tpl-1',
          title: 'Template',
          Bounties: [],
        },
      ],
    },
  },
}));

import { GET } from '@/app/api/sponsor-dashboard/templates/route';

describe('GET /api/sponsor-dashboard/templates', () => {
  beforeEach(() => {
    state.signedIn = false;
  });

  it('rejects callers without a sponsor session', async () => {
    const response = await GET(
      new NextRequest(
        'http://localhost/api/sponsor-dashboard/templates?type=bounty',
      ),
    );
    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: 'Unauthorized' });
  });

  it('returns templates for a signed-in sponsor', async () => {
    state.signedIn = true;
    const response = await GET(
      new NextRequest(
        'http://localhost/api/sponsor-dashboard/templates?type=bounty',
      ),
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual([
      { id: 'tpl-1', title: 'Template', Bounties: [] },
    ]);
  });
});
