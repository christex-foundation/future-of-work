import type { NextApiRequest, NextApiResponse } from 'next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  update: vi.fn(),
}));

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
});

vi.mock('@/features/auth/utils/getPrivyToken', () => ({
  getPrivyToken: async () => 'did:test',
}));

vi.mock('@/prisma', () => ({
  prisma: {
    user: {
      findUnique: async ({
        select,
      }: {
        select?: { currentSponsorId?: boolean };
      }) => {
        if (select && !select.currentSponsorId) {
          return { id: 'user-1', isBlocked: false };
        }
        return {
          id: 'user-1',
          isBlocked: false,
          currentSponsorId: 'sponsor-1',
        };
      },
    },
    bounties: {
      findFirst: async () => ({ id: 'listing-1', status: 'VERIFYING' }),
    },
    sponsors: {
      update: mocks.update,
    },
  },
}));

vi.mock('axios', () => ({
  default: { post: vi.fn(), get: vi.fn(), create: vi.fn() },
}));

import axios from 'axios';

import verification from '@/pages/api/sponsor/verification';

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

describe('POST /api/sponsor/verification', () => {
  beforeEach(() => {
    mocks.update.mockReset();
    mocks.update.mockResolvedValue({ id: 'sponsor-1', verificationInfo: {} });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response());
  });

  it('saves verificationInfo and makes no outside call', async () => {
    const res = pagesResponse();
    await verification(
      {
        method: 'POST',
        headers: {},
        body: {
          listingId: 'listing-1',
          superteamLead: 'Ada',
          superteamName: 'Local',
          fundingSource: 'Budget',
          telegram: 'https://t.me/validuser',
          commitToDeadline: 'yes',
        },
      } as NextApiRequest,
      res,
    );

    expect(res.statusCode).toBe(200);
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'sponsor-1' },
        data: {
          verificationInfo: expect.objectContaining({
            listingId: 'listing-1',
            telegram: 'https://t.me/validuser',
          }),
        },
      }),
    );
    expect(axios.post).not.toHaveBeenCalled();
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});
