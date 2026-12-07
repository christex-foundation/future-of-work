// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { NextApiHandler, NextApiRequest, NextApiResponse } from 'next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.VERCEL;
});

const state = vi.hoisted(() => ({
  invite: null as null | {
    readonly email: string;
    readonly expires: Date;
    readonly memberType: string;
    readonly sender: { readonly firstName: string; readonly lastName: string };
    readonly sponsor: { readonly name: string; readonly logo: string | null };
  },
}));

vi.mock('@/prisma', () => ({
  prisma: {
    userInvites: {
      findUnique: async ({
        where,
      }: {
        readonly where: { readonly token: string };
      }) => (where.token === 'real-token' ? state.invite : null),
    },
  },
}));

import handler from '@/pages/api/sponsor-dashboard/members/invite-verify';

function pagesResponse(): NextApiResponse & {
  statusCode: number;
  payload: unknown;
} {
  const response = {
    statusCode: 200,
    payload: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: unknown) {
      this.payload = body;
      return this;
    },
    setHeader() {
      return this;
    },
  };
  return response as unknown as NextApiResponse & {
    statusCode: number;
    payload: unknown;
  };
}

async function get(
  query: Record<string, string>,
): Promise<{ statusCode: number; payload: unknown }> {
  const res = pagesResponse();
  await (handler as NextApiHandler)(
    {
      method: 'GET',
      query,
      headers: {},
      socket: { remoteAddress: '127.0.0.1' },
    } as NextApiRequest,
    res,
  );
  return { statusCode: res.statusCode, payload: res.payload };
}

const validInvite = {
  email: 'ada@example.com',
  expires: new Date(Date.now() + 60_000),
  memberType: 'MEMBER',
  sender: { firstName: 'Sam', lastName: 'Sponsor' },
  sponsor: { name: 'Acme', logo: null },
};

describe('GET /api/sponsor-dashboard/members/invite-verify', () => {
  beforeEach(() => {
    state.invite = null;
  });

  it('returns the same body for an invalid token and an unknown email', async () => {
    const invalidToken = await get({ token: 'missing' });
    const unknownEmail = await get({
      token: 'missing',
      email: 'nobody@example.com',
    });
    expect(invalidToken.statusCode).toBe(404);
    expect(unknownEmail.statusCode).toBe(404);
    expect(invalidToken.payload).toEqual(unknownEmail.payload);
    expect(invalidToken.payload).toEqual({
      error: 'Invalid or expired invitation',
    });
  });

  it('returns that same body when the email does not match a valid token', async () => {
    state.invite = validInvite;
    const mismatch = await get({
      token: 'real-token',
      email: 'other@example.com',
    });
    const missing = await get({ token: 'missing' });
    state.invite = null;
    expect(mismatch.statusCode).toBe(404);
    expect(mismatch.payload).toEqual(missing.payload);
  });

  it('rejects a missing token as 400', async () => {
    const result = await get({});
    expect(result.statusCode).toBe(400);
  });

  it('returns invite details for a valid unexpired token', async () => {
    state.invite = validInvite;
    const result = await get({ token: 'real-token' });
    expect(result.statusCode).toBe(200);
    expect(result.payload).toEqual({
      sponsorName: 'Acme',
      senderName: 'Sam Sponsor',
      memberType: 'MEMBER',
      sponsorLogo: null,
      invitedEmail: 'ada@example.com',
    });
  });
});
