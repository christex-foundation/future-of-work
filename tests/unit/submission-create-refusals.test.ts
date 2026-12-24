// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { NextApiRequest, NextApiResponse } from 'next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
});

type UserRow = {
  id: string;
  privyDid: string;
  isBlocked: boolean;
  isTalentFilled: boolean;
  isPro: boolean;
  location: string | null;
  locationUpdatedAt: Date | null;
  telegram: string | null;
};

type ListingRow = {
  id: string;
  type: string;
  isActive: boolean;
  isPublished: boolean;
  isPro: boolean;
  region: string;
  deadline: string;
  minRewardAsk: number;
  maxRewardAsk: number;
  agentAccess: string;
  eligibility: readonly unknown[];
  compensationType: string;
};

type SubmissionRow = {
  readonly id: string;
  readonly userId: string;
  readonly listingId: string;
};

type CreditRow = {
  readonly userId: string;
  readonly submissionId: string;
  readonly change: number;
};

const store = vi.hoisted(() => ({
  user: {
    id: 'user-1',
    privyDid: 'did:test',
    isBlocked: false,
    isTalentFilled: true,
    isPro: false,
    location: 'Sierra Leone',
    locationUpdatedAt: null,
    telegram: null,
  } as UserRow,
  listing: {
    id: 'listing-1',
    type: 'bounty',
    isActive: true,
    isPublished: true,
    isPro: false,
    region: 'Global',
    deadline: '2099-01-01T00:00:00.000Z',
    minRewardAsk: 0,
    maxRewardAsk: 0,
    agentAccess: 'HUMAN_ONLY',
    eligibility: [],
    compensationType: 'fixed',
  } as ListingRow | null,
  existing: null as SubmissionRow | null,
  submissions: [] as SubmissionRow[],
  credits: [] as CreditRow[],
  ledgerSum: 0,
  failCreditCreate: false,
  listingError: null as Error | null,
}));

const queues = vi.hoisted(() => ({
  queueEmail: vi.fn(),
  queueAgent: vi.fn(),
}));

vi.mock('@/features/auth/utils/getPrivyToken', () => ({
  getPrivyToken: async () => 'did:test',
}));

vi.mock('@/features/emails/utils/queueEmail', () => ({
  queueEmail: queues.queueEmail,
}));

vi.mock('@/features/agents/utils/queueAgent', () => ({
  queueAgent: queues.queueAgent,
}));

vi.mock('@/prisma', () => {
  const userLookup = async ({
    where,
  }: {
    readonly where: { readonly id?: string; readonly privyDid?: string };
  }) => {
    if (where.privyDid === store.user.privyDid) return store.user;
    if (where.id === store.user.id) return store.user;
    return null;
  };

  const prisma = {
    user: {
      findUnique: userLookup,
      findUniqueOrThrow: async (args: {
        readonly where: { readonly id?: string; readonly privyDid?: string };
      }) => {
        const user = await userLookup(args);
        if (!user) throw new Error('No User found');
        return user;
      },
      update: async () => store.user,
    },
    bounties: {
      findUnique: async ({
        where,
      }: {
        readonly where: { readonly id: string };
      }) => {
        if (store.listingError) throw store.listingError;
        if (store.listing && where.id === store.listing.id) {
          return store.listing;
        }
        return null;
      },
    },
    submission: {
      findFirst: async () => store.existing,
      create: async ({
        data,
      }: {
        readonly data: {
          readonly userId: string;
          readonly listingId: string;
          readonly link: string;
        };
      }) => {
        const created = {
          id: 'sub-1',
          userId: data.userId,
          listingId: data.listingId,
          link: data.link,
          listing: { pocId: 'poc-1' },
        };
        store.submissions.push(created);
        return created;
      },
    },
    creditLedger: {
      aggregate: async () => ({ _sum: { change: store.ledgerSum } }),
      create: async ({
        data,
      }: {
        readonly data: {
          readonly userId: string;
          readonly submissionId: string;
          readonly change: number;
        };
      }) => {
        if (store.failCreditCreate) {
          throw new Error('credit insert failed');
        }
        store.credits.push({
          userId: data.userId,
          submissionId: data.submissionId,
          change: data.change,
        });
        return { id: 'credit-1', ...data };
      },
    },
    $transaction: async (run: (tx: unknown) => Promise<unknown>) => {
      const submissions = [...store.submissions];
      const credits = [...store.credits];
      try {
        return await run(prisma);
      } catch (error) {
        store.submissions = submissions;
        store.credits = credits;
        throw error;
      }
    },
  };

  return { prisma };
});

import { INTERNAL_ERROR_MESSAGE } from '@/lib/server/api-error';
import handler from '@/pages/api/submission/create';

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

function request(body: Record<string, unknown>): NextApiRequest {
  return {
    method: 'POST',
    body,
    headers: { 'x-request-id': 'req-submission-create' },
    cookies: {},
  } as unknown as NextApiRequest;
}

const validBody = {
  listingId: 'listing-1',
  link: 'https://example.com/qa-submission',
  tweet: '',
  otherInfo: 'Synthetic QA submission.',
  eligibilityAnswers: [],
  ask: null,
  telegram: 'qa_talent_1',
};

async function post(
  body: Record<string, unknown> = validBody,
): Promise<NextApiResponse & { statusCode: number; payload: unknown }> {
  const res = pagesResponse();
  await handler(request(body), res);
  return res;
}

function wroteNothing(): void {
  expect(store.submissions).toEqual([]);
  expect(store.credits).toEqual([]);
  expect(queues.queueEmail).not.toHaveBeenCalled();
}

describe('POST /api/submission/create refusals', () => {
  beforeEach(() => {
    store.user = {
      id: 'user-1',
      privyDid: 'did:test',
      isBlocked: false,
      isTalentFilled: true,
      isPro: false,
      location: 'Sierra Leone',
      locationUpdatedAt: null,
      telegram: null,
    };
    store.listing = {
      id: 'listing-1',
      type: 'bounty',
      isActive: true,
      isPublished: true,
      isPro: false,
      region: 'Global',
      deadline: '2099-01-01T00:00:00.000Z',
      minRewardAsk: 0,
      maxRewardAsk: 0,
      agentAccess: 'HUMAN_ONLY',
      eligibility: [],
      compensationType: 'fixed',
    };
    store.existing = null;
    store.submissions = [];
    store.credits = [];
    store.ledgerSum = 0;
    store.failCreditCreate = false;
    store.listingError = null;
    queues.queueEmail.mockReset();
    queues.queueAgent.mockReset();
    queues.queueEmail.mockResolvedValue(undefined);
    queues.queueAgent.mockResolvedValue(undefined);
  });

  it('[AC:#109/I109-5] second submit by the same user to the same listing returns 409, not 500, and writes nothing', async () => {
    store.existing = {
      id: 'sub-existing',
      userId: 'user-1',
      listingId: 'listing-1',
    };

    const res = await post();

    expect(res.statusCode).toBe(409);
    expect(res.payload).toEqual({ error: 'Submission already exists' });
    wroteNothing();
  });

  it('[AC:#242/I242-10] closed listing returns 409 and writes nothing', async () => {
    if (store.listing) store.listing.deadline = '2020-01-01T00:00:00.000Z';

    const res = await post();

    expect(res.statusCode).toBe(409);
    expect(res.payload).toEqual({ error: 'Submissions closed' });
    wroteNothing();
  });

  it('[AC:#242/I242-10] unpublished listing returns 409 and writes nothing', async () => {
    if (store.listing) store.listing.isPublished = false;

    const res = await post();

    expect(res.statusCode).toBe(409);
    expect(res.payload).toEqual({ error: 'Listing is not published' });
    wroteNothing();
  });

  it('[AC:#242/I242-10] unknown listing returns 404 and writes nothing', async () => {
    const res = await post({ ...validBody, listingId: 'missing-listing' });

    expect(res.statusCode).toBe(404);
    expect(res.payload).toEqual({ error: 'Listing not found' });
    wroteNothing();
  });

  it('[AC:#242/I242-10] invalid body returns 400 with field errors and writes nothing', async () => {
    const res = await post({
      listingId: 'listing-1',
      link: '',
      tweet: '',
      otherInfo: '',
      eligibilityAnswers: [],
      ask: null,
    });

    expect(res.statusCode).toBe(400);
    const payload = res.payload as {
      readonly error: {
        readonly fieldErrors: { readonly link?: readonly string[] };
      };
    };
    expect(payload.error.fieldErrors.link).toEqual([
      'Add a valid link to continue',
    ]);
    expect(JSON.stringify(res.payload)).not.toMatch(/stack/i);
    wroteNothing();
  });

  it('[AC:#242/I242-10] blocked user returns 403 and writes nothing', async () => {
    store.user.isBlocked = true;

    const res = await post();

    expect(res.statusCode).toBe(403);
    expect(res.payload).toEqual({ error: 'User is blocked' });
    wroteNothing();
  });

  it('[AC:BOUNTY-SUB-1] a typeform host-only bounty URL is stored as an https link', async () => {
    const res = await post({
      ...validBody,
      link: 'example.com/qa-submission',
      tweet: '',
      telegram: '',
    });

    expect(res.statusCode).toBe(200);
    expect(store.submissions).toEqual([
      expect.objectContaining({
        id: 'sub-1',
        userId: 'user-1',
        listingId: 'listing-1',
        link: 'https://example.com/qa-submission',
      }),
    ]);
  });

  it('[AC:#242/I242-10] success writes one submission and one −1 credit entry', async () => {
    const res = await post();

    expect(res.statusCode).toBe(200);
    expect(res.payload).toEqual(
      expect.objectContaining({
        id: 'sub-1',
        userId: 'user-1',
        listingId: 'listing-1',
      }),
    );
    expect(store.submissions).toHaveLength(1);
    expect(store.credits).toEqual([
      { userId: 'user-1', submissionId: 'sub-1', change: -1 },
    ]);
    expect(queues.queueEmail).toHaveBeenCalledTimes(1);
  });

  it('[AC:#242/I242-10] balance 0 returns 403 and writes no rows', async () => {
    store.ledgerSum = -3;

    const res = await post();

    expect(res.statusCode).toBe(403);
    expect(res.payload).toEqual({
      error: 'Insufficient credits',
      message: 'You need at least 1 credit to make a submission.',
    });
    wroteNothing();
  });

  it('[AC:#242/I242-10] credit insert failure leaves no submission row', async () => {
    store.failCreditCreate = true;

    const res = await post();

    expect(res.statusCode).toBe(500);
    expect(res.payload).toEqual({
      error: INTERNAL_ERROR_MESSAGE,
      requestId: 'req-submission-create',
    });
    wroteNothing();
  });

  it('an unexpected prisma error returns 500 with only { error, requestId }', async () => {
    store.listingError = new Error('relation "Bounties" does not exist');

    const res = await post();

    expect(res.statusCode).toBe(500);
    const payload = res.payload as Record<string, unknown>;
    expect(Object.keys(payload).sort()).toEqual(['error', 'requestId']);
    expect(payload.error).toBe(INTERNAL_ERROR_MESSAGE);
    expect(JSON.stringify(payload)).not.toContain('Bounties');
    wroteNothing();
  });
});
