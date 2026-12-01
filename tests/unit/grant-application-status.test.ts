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
  applicationStatus: 'Pending',
  stalePending: false,
  holdReads: false,
  readers: 0,
  releaseReads: () => {},
  readsHeld: Promise.resolve(),
}));

vi.mock('@/features/auth/utils/getPrivyToken', () => ({
  getPrivyToken: async () => 'did:test',
}));

vi.mock('@/features/emails/utils/queueEmail', () => ({
  queueEmail: async () => undefined,
}));

const trancheCalls = vi.hoisted(() => ({ count: 0 }));

vi.mock('@/features/grants/utils/createTranche', () => ({
  createTranche: async () => {
    trancheCalls.count += 1;
  },
}));

vi.mock('@/server/tokenList', () => ({
  getTokenBySymbol: async () => ({ mintAddress: 'mint' }),
}));

vi.mock('@/features/wallet/utils/fetchTokenUSDValue', () => ({
  fetchTokenUSDValue: async () => 1,
}));

vi.mock('@/features/credits/utils/allocateCredits', () => ({
  addGrantWinBonusCredit: async () => undefined,
}));

vi.mock('@/prisma', () => {
  const sponsorUser = {
    id: 'sponsor-user',
    privyDid: 'did:test',
    currentSponsorId: 'sponsor-1',
    role: 'ADMIN',
    hackathonId: null,
    isBlocked: false,
  };
  const grant = {
    id: 'grant-1',
    sponsorId: 'sponsor-1',
    isNative: false,
    airtableId: null,
    title: 'Grant',
    token: 'USDC',
    maxReward: 1000,
    emailSalutation: null,
  };

  function application() {
    return {
      id: 'app-1',
      applicationStatus: state.stalePending
        ? 'Pending'
        : state.applicationStatus,
      grantId: 'grant-1',
      userId: 'talent-1',
      label: 'Unreviewed',
      grant,
      user: {
        firstName: 'Ada',
        lastName: 'Lovelace',
        email: 'ada@example.com',
        twitter: null,
        discord: null,
      },
    };
  }

  const prisma = {
    user: {
      findUnique: async ({
        where,
      }: {
        readonly where: { readonly privyDid?: string };
      }) => (where.privyDid === sponsorUser.privyDid ? sponsorUser : null),
    },
    grants: {
      findUnique: async () => grant,
    },
    grantApplication: {
      findMany: async () => {
        if (state.holdReads && state.readers < 2) {
          state.readers += 1;
          if (state.readers >= 2) {
            state.releaseReads();
          }
          await state.readsHeld;
        }
        return [application()];
      },
      updateMany: async ({
        where,
        data,
      }: {
        readonly where: { readonly applicationStatus: string };
        readonly data: { readonly applicationStatus: string };
      }) => {
        if (where.applicationStatus !== state.applicationStatus) {
          return { count: 0 };
        }
        state.applicationStatus = data.applicationStatus;
        return { count: 1 };
      },
    },
    $transaction: async (run: (tx: object) => Promise<unknown>) => run(prisma),
  };
  return { prisma };
});

import updateStatus from '@/pages/api/sponsor-dashboard/grants/update-application-status';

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

function statusRequest() {
  return {
    method: 'POST',
    body: {
      data: [{ id: 'app-1' }],
      applicationStatus: 'Rejected',
    },
    headers: { authorization: 'Bearer test' },
    cookies: {},
  };
}

function approvalRequest() {
  return {
    method: 'POST',
    body: {
      data: [{ id: 'app-1', approvedAmount: 100 }],
      applicationStatus: 'Approved',
    },
    headers: { authorization: 'Bearer test' },
    cookies: {},
  };
}

beforeEach(() => {
  state.applicationStatus = 'Pending';
  state.stalePending = false;
  state.holdReads = false;
  state.readers = 0;
  trancheCalls.count = 0;
  state.readsHeld = new Promise<void>((resolve) => {
    state.releaseReads = resolve;
  });
});

describe('grant application status compare-and-set', () => {
  it('returns 409 when the conditional update matches 0 rows', async () => {
    state.applicationStatus = 'Approved';
    state.stalePending = true;
    const res = pagesResponse();

    await updateStatus(statusRequest() as never, res);

    expect(res.statusCode).toBe(409);
    expect(res.payload).toEqual({ error: 'Grant application status changed' });
    expect(state.applicationStatus).toBe('Approved');
  });

  it('lets exactly one of two concurrent status changes succeed', async () => {
    state.holdReads = true;
    const first = pagesResponse();
    const second = pagesResponse();

    await Promise.all([
      updateStatus(statusRequest() as never, first),
      updateStatus(statusRequest() as never, second),
    ]);

    const statuses = [first.statusCode, second.statusCode].sort();
    expect(statuses).toEqual([200, 409]);
    expect(state.applicationStatus).toBe('Rejected');
  });

  it('creates no tranche when two concurrent approvals race', async () => {
    state.holdReads = true;
    const first = pagesResponse();
    const second = pagesResponse();

    await Promise.all([
      updateStatus(approvalRequest() as never, first),
      updateStatus(approvalRequest() as never, second),
    ]);

    const statuses = [first.statusCode, second.statusCode].sort();
    expect(statuses).toEqual([200, 409]);
    expect(trancheCalls.count).toBe(0);
  });
});
