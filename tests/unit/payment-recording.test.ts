import type { NextApiRequest, NextApiResponse } from 'next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  privyDid: 'did:test' as string | null,
  sponsorId: 'sponsor-a',
  listingSponsorId: 'sponsor-a',
  listingType: 'bounty' as 'bounty' | 'project',
  recordCalls: [] as unknown[],
}));

const mocks = vi.hoisted(() => ({
  validatePayment: vi.fn(),
  recordPayment: vi.fn(),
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

vi.mock('@/lib/server/data/payments', () => ({
  PaymentError: class PaymentError extends Error {
    statusCode: number;
    constructor(statusCode: number, message: string) {
      super(message);
      this.statusCode = statusCode;
    }
  },
  toPaymentDetails: (
    payments: Array<{
      externalRef: string | null;
      amount: number;
      tranche: number;
      status: string;
    }>,
  ) =>
    payments
      .filter((row) => row.status !== 'VOIDED')
      .map((row) => ({
        txId: row.externalRef ?? '',
        amount: row.amount,
        tranche: row.tranche,
      })),
  recordPayment: mocks.recordPayment,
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
        isPaid: false,
        payments: [],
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
          isPaid: false,
          payments: [],
          user: { walletAddress: 'winner-wallet' },
        },
      ],
    },
    payment: {
      findMany: async () => [],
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
    state.listingType = 'bounty';
    state.recordCalls = [];
    mocks.validatePayment.mockReset();
    mocks.validatePayment.mockResolvedValue({ isValid: true, actualAmount: 10 });
    mocks.recordPayment.mockReset();
    mocks.recordPayment.mockImplementation(async (input: unknown) => {
      state.recordCalls.push(input);
      return {
        isPaid: true,
        payment: { id: 'pay-1' },
        payments: [
          {
            externalRef: (input as { externalRef: string }).externalRef,
            amount: (input as { amount: number }).amount,
            tranche: (input as { tranche: number }).tranche,
            status: 'CONFIRMED',
          },
        ],
      };
    });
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
    expect(state.recordCalls).toEqual([]);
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
    expect(state.recordCalls).toEqual([]);
  });

  it('records a confirmed crypto payment after on-chain validation', async () => {
    const res = pagesResponse();
    await addPayment(
      request({
        id: 'sub-1',
        paymentDetails: [{ txId: 'new-tx', amount: 10, tranche: 1 }],
      }),
      res,
    );
    expect(res.statusCode).toBe(200);
    expect(mocks.validatePayment).toHaveBeenCalled();
    expect(state.recordCalls[0]).toMatchObject({
      submissionId: 'sub-1',
      method: 'CRYPTO',
      status: 'CONFIRMED',
      externalRef: 'new-tx',
    });
  });

  it('records an external payment after validation', async () => {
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
    expect(state.recordCalls[0]).toMatchObject({
      submissionId: 'sub-1',
      method: 'CRYPTO',
      status: 'CONFIRMED',
      externalRef: 'ext-tx',
    });
  });
});
