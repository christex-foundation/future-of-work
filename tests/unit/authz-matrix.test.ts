import type { NextApiHandler, NextApiRequest, NextApiResponse } from 'next';
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
});

type UserRow = {
  readonly id: string;
  readonly isBlocked: boolean;
  readonly currentSponsorId: string | null;
  readonly role: string;
};

type AgentRow = {
  readonly id: string;
  readonly userId: string;
  readonly claimedByUserId: string | null;
  readonly status: string;
};

type Membership = {
  readonly userId: string;
  readonly sponsorId: string;
};

const state = vi.hoisted(() => ({
  user: null as UserRow | null,
  agent: null as AgentRow | null,
  memberships: [] as Membership[],
}));

vi.mock('@/lib/privy', () => ({
  privy: {
    utils: () => ({
      auth: () => ({
        verifyAuthToken: async (token: string) => {
          if (token === 'expired') throw new Error('Token expired');
          if (token === 'forged') throw new Error('Invalid token');
          if (token === 'valid') return { user_id: 'did:privy:alice' };
          throw new Error(`unexpected token ${token}`);
        },
      }),
    }),
  },
}));

vi.mock('@/prisma', () => ({
  prisma: {
    user: {
      findUnique: async () => state.user,
    },
    agent: {
      findUnique: async () => state.agent,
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

import { withAgentAuth } from '@/features/auth/utils/withAgentAuth';
import { withAuth } from '@/features/auth/utils/withAuth';
import { withSponsorAuth } from '@/features/auth/utils/withSponsorAuth';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);

function pagesResponse(): NextApiResponse & {
  statusCode: number;
  payload: unknown;
  headers: Record<string, string>;
} {
  const response = {
    statusCode: 200,
    payload: undefined as unknown,
    headers: {} as Record<string, string>,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: unknown) {
      this.payload = body;
      return this;
    },
    setHeader(name: string, value: string) {
      this.headers[name] = value;
      return this;
    },
  };
  return response as unknown as NextApiResponse & {
    statusCode: number;
    payload: unknown;
    headers: Record<string, string>;
  };
}

function pagesRequest(headers: Record<string, string> = {}): NextApiRequest {
  return {
    method: 'GET',
    headers,
    cookies: {},
  } as NextApiRequest;
}

const okUser: UserRow = {
  id: 'user-1',
  isBlocked: false,
  currentSponsorId: 'sponsor-1',
  role: 'USER',
};

async function invoke(
  wrapper: (handler: never) => NextApiHandler,
  req: NextApiRequest,
): Promise<{
  statusCode: number;
  payload: unknown;
  headers: Record<string, string>;
}> {
  const res = pagesResponse();
  const inner = async (
    innerReq: { userId?: string },
    innerRes: NextApiResponse,
  ): Promise<void> => {
    innerRes.status(200).json({
      ok: true,
      userId: innerReq.userId,
    });
  };
  const handler = wrapper(inner as never);
  await handler(req, res);
  return {
    statusCode: res.statusCode,
    payload: res.payload,
    headers: res.headers,
  };
}

describe('auth wrapper matrix', () => {
  beforeEach(() => {
    state.user = null;
    state.agent = null;
    state.memberships = [];
  });

  describe('withAuth', () => {
    it('returns 401 when the credential is missing', async () => {
      const result = await invoke(withAuth, pagesRequest());
      expect(result.statusCode).toBe(401);
      expect(result.headers['Cache-Control']).toBe('private, no-store');
    });

    it('returns 401 when the credential is forged', async () => {
      const result = await invoke(
        withAuth,
        pagesRequest({ authorization: 'Bearer forged' }),
      );
      expect(result.statusCode).toBe(401);
    });

    it('returns 401 when the credential is expired', async () => {
      const result = await invoke(
        withAuth,
        pagesRequest({ authorization: 'Bearer expired' }),
      );
      expect(result.statusCode).toBe(401);
    });

    it('returns 403 when the user record is missing', async () => {
      const result = await invoke(
        withAuth,
        pagesRequest({ authorization: 'Bearer valid' }),
      );
      expect(result.statusCode).toBe(403);
    });

    it('returns 403 when the user is blocked', async () => {
      state.user = { ...okUser, isBlocked: true };
      const result = await invoke(
        withAuth,
        pagesRequest({ authorization: 'Bearer valid' }),
      );
      expect(result.statusCode).toBe(403);
    });

    it('calls the handler for a signed-in user', async () => {
      state.user = okUser;
      const result = await invoke(
        withAuth,
        pagesRequest({ authorization: 'Bearer valid' }),
      );
      expect(result).toEqual({
        statusCode: 200,
        payload: { ok: true, userId: 'user-1' },
        headers: { 'Cache-Control': 'private, no-store' },
      });
    });
  });

  describe('withSponsorAuth', () => {
    it('returns 401 when the credential is missing', async () => {
      const result = await invoke(withSponsorAuth, pagesRequest());
      expect(result.statusCode).toBe(401);
    });

    it('returns 401 when the credential is forged', async () => {
      const result = await invoke(
        withSponsorAuth,
        pagesRequest({ authorization: 'Bearer forged' }),
      );
      expect(result.statusCode).toBe(401);
    });

    it('returns 401 when the credential is expired', async () => {
      const result = await invoke(
        withSponsorAuth,
        pagesRequest({ authorization: 'Bearer expired' }),
      );
      expect(result.statusCode).toBe(401);
    });

    it('returns 403 when the caller has no sponsor role', async () => {
      state.user = { ...okUser, currentSponsorId: null };
      const result = await invoke(
        withSponsorAuth,
        pagesRequest({ authorization: 'Bearer valid' }),
      );
      expect(result.statusCode).toBe(403);
    });

    it('returns 403 when the user is blocked', async () => {
      state.user = { ...okUser, isBlocked: true };
      const result = await invoke(
        withSponsorAuth,
        pagesRequest({ authorization: 'Bearer valid' }),
      );
      expect(result.statusCode).toBe(403);
    });

    it('calls the handler for a sponsor member', async () => {
      state.user = okUser;
      state.memberships = [{ userId: 'user-1', sponsorId: 'sponsor-1' }];
      const result = await invoke(
        withSponsorAuth,
        pagesRequest({ authorization: 'Bearer valid' }),
      );
      expect(result.statusCode).toBe(200);
      expect(result.payload).toMatchObject({ ok: true, userId: 'user-1' });
    });

    it('[AC:#242/I242-8] calls the handler when currentSponsorId is null but user_sponsors has a row', async () => {
      state.user = { ...okUser, currentSponsorId: null };
      state.memberships = [{ userId: 'user-1', sponsorId: 'sponsor-1' }];
      const result = await invoke(
        withSponsorAuth,
        pagesRequest({ authorization: 'Bearer valid' }),
      );
      expect(result.statusCode).toBe(200);
      expect(result.payload).toMatchObject({ ok: true, userId: 'user-1' });
    });
  });

  describe('withAgentAuth', () => {
    it('returns 401 when the credential is missing', async () => {
      const result = await invoke(withAgentAuth, pagesRequest());
      expect(result.statusCode).toBe(401);
    });

    it('returns 401 when the credential is forged', async () => {
      const result = await invoke(
        withAgentAuth,
        pagesRequest({ authorization: 'Bearer forged-agent' }),
      );
      expect(result.statusCode).toBe(401);
    });

    it('returns 401 when the agent key is inactive', async () => {
      state.agent = {
        id: 'agent-1',
        userId: 'user-1',
        claimedByUserId: null,
        status: 'INACTIVE',
      };
      const result = await invoke(
        withAgentAuth,
        pagesRequest({ authorization: 'Bearer agent-secret-key' }),
      );
      expect(result.statusCode).toBe(401);
    });

    it('calls the handler for an active agent', async () => {
      state.agent = {
        id: 'agent-1',
        userId: 'user-1',
        claimedByUserId: null,
        status: 'ACTIVE',
      };
      const result = await invoke(
        withAgentAuth,
        pagesRequest({ authorization: 'Bearer agent-secret-key' }),
      );
      expect(result.statusCode).toBe(200);
      expect(result.payload).toMatchObject({ ok: true, userId: 'user-1' });
    });
  });

  it('has no admin wrapper and no step-up on the existing wrappers', () => {
    const utilsDir = path.join(repoRoot, 'src/features/auth/utils');
    const admin = readdirSync(utilsDir).filter((name) =>
      /^withAdmin/i.test(name),
    );
    expect(admin).toEqual([]);

    for (const name of [
      'withAuth.ts',
      'withSponsorAuth.ts',
      'withAgentAuth.ts',
    ]) {
      const text = readFileSync(path.join(utilsDir, name), 'utf8');
      expect(text).not.toMatch(/step[_-]?up/i);
    }
  });
});
