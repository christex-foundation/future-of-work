import type { NextApiResponse } from 'next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.VERCEL;
});

const state = vi.hoisted(() => ({
  claimedByUserId: null as string | null,
  staleUnclaimed: false,
  holdReads: false,
  readers: 0,
  releaseReads: () => {},
  readsHeld: Promise.resolve(),
}));

vi.mock('@/features/auth/utils/getPrivyToken', () => ({
  getPrivyToken: async () => 'did:test',
}));

vi.mock('@/prisma', () => {
  const user = {
    id: 'user-1',
    privyDid: 'did:test',
    isBlocked: false,
    isTalentFilled: true,
  };
  const prisma = {
    user: {
      findUnique: async ({
        where,
      }: {
        readonly where: { readonly privyDid?: string; readonly id?: string };
      }) => {
        if (where.privyDid === user.privyDid || where.id === user.id) {
          return user;
        }
        return null;
      },
    },
    agent: {
      findUnique: async () => {
        if (state.holdReads) {
          state.readers += 1;
          if (state.readers >= 2) {
            state.releaseReads();
          }
          await state.readsHeld;
        }
        return {
          id: 'agent-1',
          userId: 'agent-user',
          claimedByUserId: state.staleUnclaimed ? null : state.claimedByUserId,
          status: 'ACTIVE',
          user: { username: 'agentbot' },
        };
      },
      updateMany: async ({
        where,
        data,
      }: {
        readonly where: { readonly claimedByUserId: string | null };
        readonly data: { readonly claimedByUserId: string };
      }) => {
        if (where.claimedByUserId !== null || state.claimedByUserId !== null) {
          return { count: 0 };
        }
        state.claimedByUserId = data.claimedByUserId;
        return { count: 1 };
      },
    },
    submission: {
      updateMany: async () => ({ count: 1 }),
    },
    $transaction: async (run: (tx: object) => Promise<unknown>) => run(prisma),
  };
  return { prisma };
});

import claim from '@/pages/api/agents/claim';

function pagesResponse(): NextApiResponse & {
  statusCode: number;
  payload: unknown;
} {
  const response = {
    statusCode: 0,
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

function claimRequest(address: string) {
  return {
    method: 'POST',
    body: { claimCode: 'CLAIM' },
    headers: { authorization: 'Bearer test' },
    socket: { remoteAddress: address },
    cookies: {},
  };
}

beforeEach(() => {
  state.claimedByUserId = null;
  state.staleUnclaimed = false;
  state.holdReads = false;
  state.readers = 0;
  state.readsHeld = new Promise<void>((resolve) => {
    state.releaseReads = resolve;
  });
});

describe('agent claim compare-and-set', () => {
  it('returns 409 when the conditional update matches 0 rows', async () => {
    state.claimedByUserId = 'other-user';
    state.staleUnclaimed = true;
    const res = pagesResponse();

    await claim(claimRequest('127.0.0.1') as never, res);

    expect(res.statusCode).toBe(409);
    expect(res.payload).toEqual({ error: 'Agent already claimed' });
    expect(state.claimedByUserId).toBe('other-user');
  });

  it('lets exactly one of two concurrent claims succeed', async () => {
    state.holdReads = true;
    const first = pagesResponse();
    const second = pagesResponse();

    await Promise.all([
      claim(claimRequest('127.0.0.2') as never, first),
      claim(claimRequest('127.0.0.2') as never, second),
    ]);

    const statuses = [first.statusCode, second.statusCode].sort();
    expect(statuses).toEqual([200, 409]);
    expect(state.claimedByUserId).toBe('user-1');
  });
});
