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
  applicationStatus: 'Approved',
  staleApproved: false,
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

vi.mock('@/lib/privy', () => ({
  privy: {},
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
    pocId: 'poc-1',
  };

  function application() {
    return {
      id: 'app-1',
      grantId: 'grant-1',
      applicationStatus: state.staleApproved
        ? 'Approved'
        : state.applicationStatus,
      user: { id: 'talent-1' },
      grant,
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
      findUnique: async () => {
        if (state.holdReads && state.readers < 2) {
          state.readers += 1;
          if (state.readers >= 2) {
            state.releaseReads();
          }
          await state.readsHeld;
        }
        return application();
      },
      updateMany: async ({
        where,
      }: {
        readonly where: { readonly applicationStatus: string };
      }) => {
        if (where.applicationStatus !== state.applicationStatus) {
          return { count: 0 };
        }
        state.applicationStatus = 'Completed';
        return { count: 1 };
      },
    },
  };
  return { prisma };
});

import updateShipProgress from '@/pages/api/sponsor-dashboard/grants/update-ship-progress';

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

function progressRequest() {
  return {
    method: 'PUT',
    body: { id: 'app-1' },
    headers: { authorization: 'Bearer test' },
    cookies: {},
  };
}

beforeEach(() => {
  state.applicationStatus = 'Approved';
  state.staleApproved = false;
  state.holdReads = false;
  state.readers = 0;
  state.readsHeld = new Promise<void>((resolve) => {
    state.releaseReads = resolve;
  });
});

describe('grant ship progress compare-and-set', () => {
  it('returns 409 when the conditional update matches 0 rows', async () => {
    state.applicationStatus = 'Completed';
    state.staleApproved = true;
    const res = pagesResponse();

    await updateShipProgress(progressRequest() as never, res);

    expect(res.statusCode).toBe(409);
    expect(res.payload).toEqual({ error: 'Grant application status changed' });
    expect(state.applicationStatus).toBe('Completed');
  });

  it('lets exactly one of two concurrent completions succeed', async () => {
    state.holdReads = true;
    const first = pagesResponse();
    const second = pagesResponse();

    await Promise.all([
      updateShipProgress(progressRequest() as never, first),
      updateShipProgress(progressRequest() as never, second),
    ]);

    const statuses = [first.statusCode, second.statusCode].sort();
    expect(statuses).toEqual([200, 409]);
    expect(state.applicationStatus).toBe('Completed');
  });
});
