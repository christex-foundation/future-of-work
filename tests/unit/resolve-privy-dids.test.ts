import type { NextApiRequest, NextApiResponse } from 'next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.VERCEL;
});

const state = vi.hoisted(() => ({
  role: 'USER',
  lookedUpIds: false,
}));

vi.mock('@/features/auth/utils/getPrivyToken', () => ({
  getPrivyToken: async () => 'did:privy:caller',
}));

vi.mock('@/prisma', () => ({
  prisma: {
    user: {
      findUnique: async ({
        where,
      }: {
        readonly where: { readonly privyDid?: string; readonly id?: string };
      }) => {
        if (where.privyDid === 'did:privy:caller') {
          return { id: 'user-1', isBlocked: false };
        }
        if (where.id === 'user-1') {
          return { id: 'user-1', role: state.role };
        }
        return null;
      },
      findMany: async () => {
        state.lookedUpIds = true;
        return [{ id: 'user-2', privyDid: 'did:privy:other' }];
      },
    },
  },
}));

import handler from '@/pages/api/user/resolve-privy-dids';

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

const request = { method: 'GET', headers: {} } as NextApiRequest;

describe('GET /api/user/resolve-privy-dids', () => {
  beforeEach(() => {
    state.role = 'USER';
    state.lookedUpIds = false;
  });

  it('refuses a normal signed-in user', async () => {
    const response = pagesResponse();
    await handler(request, response);

    expect(response.statusCode).toBe(403);
    expect(state.lookedUpIds).toBe(false);
  });

  it('resolves ids for an operator', async () => {
    state.role = 'GOD';
    const response = pagesResponse();
    await handler(request, response);

    expect(response.statusCode).toBe(200);
    expect(state.lookedUpIds).toBe(true);
    expect(response.payload).toEqual({ userIds: [] });
  });
});
