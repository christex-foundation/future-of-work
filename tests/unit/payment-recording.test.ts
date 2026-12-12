import type { NextApiRequest, NextApiResponse } from 'next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  privyDid: 'did:test' as string | null,
  sponsorId: 'sponsor-a',
  listingSponsorId: 'sponsor-a',
  paymentDetails: [{ txId: 'old-tx', amount: 4, tranche: 1 }] as Array<{
    txId: string;
    amount: number;
    tranche: number;
    recordedBy?: string;
    recordedAt?: string;
    correction?: {
      recordedBy: string;
      recordedAt: string;
      previousTxId: string;
      previousAmount: number;
    };
  }>,
  listingType: 'bounty' as 'bounty' | 'project',
  updatedPayment: null as unknown,
}));

const mocks = vi.hoisted(() => ({
  validatePayment: vi.fn(),
}));

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
});

vi.mock('@/features/auth/utils/getPrivyToken', () => ({
  getPrivyToken: async () => state.privyDid,
}));

vi.mock('@/features/emails/utils/queueEmail', () => ({
  queueEmail: async () => undefined,
}));

vi.mock('@/features/wallet/utils/fetchTokenUSDValue', () => ({
  fetchTokenUSDValue: async () => 1,
}));

vi.mock('@/server/tokenList', () => ({
  getTokenBySymbol: async () => ({
    mintAddress: 'mint',
    tokenSymbol: 'USDC',
    decimals: 6,
  }),
}));

vi.mock('@/features/sponsor-dashboard/utils/paymentRPCValidation', () => ({
  validatePayment: mocks.validatePayment,
}));

vi.mock('@/prisma', () => ({
  prisma: {
    $queryRaw: async () => [],
    user: {
      findUnique: async () =>
        state.privyDid
          ? {
              id: 'user-1',
              currentSponsorId: state.sponsorId,
              role: 'ADMIN',
              isBlocked: false,
            }
          : null,
    },
    submission: {
      findUnique: async () => ({
        id: 'sub-1',
        listingId: 'listing-1',
        winnerPosition: 1,
        paymentDetails: state.paymentDetails,
        isPaid: false,
        user: { walletAddress: 'winner-wallet' },
        listing: {
          id: 'listing-1',
          type: state.listingType,
          sponsorId: state.listingSponsorId,
          token: 'USDC',
          rewards: { '1': 10 },
          isWinnersAnnounced: true,
        },
      }),
      findMany: async () => [
        {
          id: 'sub-1',
          listingId: 'listing-1',
          winnerPosition: 1,
          paymentDetails: state.paymentDetails,
          isPaid: false,
          user: { walletAddress: 'winner-wallet' },
        },
      ],
      update: async ({ data }: { data: { paymentDetails: unknown } }) => {
        state.updatedPayment = data;
        if (Array.isArray(data.paymentDetails)) {
          state.paymentDetails =
            data.paymentDetails as typeof state.paymentDetails;
        }
        return { id: 'sub-1', ...data };
      },
    },
    bounties: {
      findUnique: async () => ({
        id: 'listing-1',
        sponsorId: state.listingSponsorId,
        type: state.listingType,
        token: 'USDC',
        rewards: { '1': 10 },
        isWinnersAnnounced: true,
        sponsor: { id: state.listingSponsorId },
      }),
      update: async () => ({ id: 'listing-1' }),
    },
  },
}));

import addPayment from '@/pages/api/sponsor-dashboard/submission/add-payment';
import verifyExternalPayment from '@/pages/api/sponsor-dashboard/listings/verify-external-payment';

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

function request(body: unknown): NextApiRequest {
  return {
    method: 'POST',
    body,
    headers: {},
  } as NextApiRequest;
}

describe('payment recording', () => {
  beforeEach(() => {
    state.privyDid = 'did:test';
    state.sponsorId = 'sponsor-a';
    state.listingSponsorId = 'sponsor-a';
    state.paymentDetails = [{ txId: 'old-tx', amount: 4, tranche: 1 }];
    state.listingType = 'bounty';
    state.updatedPayment = null;
    mocks.validatePayment.mockReset();
    mocks.validatePayment.mockResolvedValue({ isValid: true });
    vi.useRealTimers();
  });

  it('rejects an unauthenticated add-payment call', async () => {
    state.privyDid = null;
    const res = pagesResponse();
    await addPayment(
      request({
        id: 'sub-1',
        paymentDetails: [{ txId: 'new-tx', amount: 10, tranche: 1 }],
      }),
      res,
    );
    expect(res.statusCode).toBe(401);
    expect(res.statusCode).not.toBe(503);
    expect(state.updatedPayment).toBeNull();
  });

  it('rejects a member of business A recording a payment for business B', async () => {
    state.sponsorId = 'sponsor-a';
    state.listingSponsorId = 'sponsor-b';
    const res = pagesResponse();
    await addPayment(
      request({
        id: 'sub-1',
        paymentDetails: [{ txId: 'new-tx', amount: 10, tranche: 1 }],
      }),
      res,
    );
    expect(res.statusCode).toBe(403);
    expect(mocks.validatePayment).not.toHaveBeenCalled();
    expect(state.updatedPayment).toBeNull();
  });

  it('[AC:#242/I242-17] first stored payment entry carries recordedBy and recordedAt', async () => {
    state.paymentDetails = [];
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-12T11:00:00.000Z'));
    const res = pagesResponse();
    await addPayment(
      request({
        id: 'sub-1',
        paymentDetails: [{ txId: 'tx-1', amount: 10, tranche: 1 }],
      }),
      res,
    );
    expect(res.statusCode).toBe(200);
    const written = state.updatedPayment as {
      isPaid: boolean;
      paymentDetails: Array<{
        txId: string;
        amount: number;
        tranche: number;
        recordedBy?: string;
        recordedAt?: string;
        correction?: unknown;
      }>;
    };
    expect(written.isPaid).toBe(true);
    expect(written.paymentDetails).toEqual([
      {
        txId: 'tx-1',
        amount: 10,
        tranche: 1,
        recordedBy: 'user-1',
        recordedAt: '2026-12-12T11:00:00.000Z',
      },
    ]);
  });

  it('[AC:#242/I242-17] recording the same txId twice leaves one entry', async () => {
    state.paymentDetails = [];
    const body = {
      id: 'sub-1',
      paymentDetails: [{ txId: 'tx-1', amount: 10, tranche: 1 }],
    };
    const firstRes = pagesResponse();
    await addPayment(request(body), firstRes);
    expect(firstRes.statusCode).toBe(200);
    const afterFirst = state.updatedPayment;
    const secondRes = pagesResponse();
    await addPayment(request(body), secondRes);
    expect(secondRes.statusCode).toBe(200);
    const written = state.updatedPayment as {
      paymentDetails: Array<{ txId: string; correction?: unknown }>;
    };
    expect(written.paymentDetails).toHaveLength(1);
    expect(written.paymentDetails[0]?.txId).toBe('tx-1');
    expect(written.paymentDetails[0]?.correction).toBeUndefined();
    expect(written).toEqual(afterFirst);
  });

  it('[AC:#242/I242-17] a different txId for the same tranche adds a correction', async () => {
    const res = pagesResponse();
    await addPayment(
      request({
        id: 'sub-1',
        paymentDetails: [{ txId: 'new-tx', amount: 10, tranche: 1 }],
      }),
      res,
    );
    expect(res.statusCode).toBe(200);
    const written = state.updatedPayment as {
      isPaid: boolean;
      paymentDetails: Array<{
        txId: string;
        amount: number;
        correction?: { previousTxId: string };
      }>;
    };
    expect(written.isPaid).toBe(true);
    expect(written.paymentDetails).toHaveLength(2);
    expect(written.paymentDetails[0]).toEqual({
      txId: 'old-tx',
      amount: 4,
      tranche: 1,
    });
    expect(written.paymentDetails[1]?.txId).toBe('new-tx');
    expect(written.paymentDetails[1]?.correction?.previousTxId).toBe('old-tx');
  });

  it('appends an external payment without replacing the earlier entry', async () => {
    vi.useFakeTimers();
    const res = pagesResponse();
    const pending = verifyExternalPayment(
      request({
        listingId: 'listing-1',
        paymentLinks: [
          {
            submissionId: 'sub-1',
            txId: 'ext-tx',
            link: 'https://example.com/tx/ext-tx',
            isVerified: false,
          },
        ],
      }),
      res,
    );
    await vi.runAllTimersAsync();
    await pending;
    expect(res.statusCode).toBe(200);
    expect(res.statusCode).not.toBe(503);
    const written = state.updatedPayment as {
      paymentDetails: Array<{ txId: string }>;
    };
    expect(written.paymentDetails.map((entry) => entry.txId)).toEqual([
      'old-tx',
      'ext-tx',
    ]);
  });
});
