import type { NextApiHandler, NextApiResponse } from 'next';
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.VERCEL;
});

const mocks = vi.hoisted(() => ({
  submissionFindMany: vi.fn(),
}));

vi.mock('@/lib/privy', () => ({
  privy: {},
}));

vi.mock('@/prisma', () => ({
  prisma: {
    submission: {
      findMany: mocks.submissionFindMany,
    },
  },
}));

vi.mock('@/features/emails/utils/queueEmail', () => ({
  queueEmail: async () => undefined,
}));

import { POST as requestTranche } from '@/app/api/grant-application/request-tranche/route';
import { POST as updateTrancheStatus } from '@/app/api/sponsor-dashboard/grants/update-tranche-status/route';
import { POST as createSignedTransaction } from '@/app/api/wallet/create-signed-transaction/route';
import { FEATURE_DISABLED } from '@/lib/post-launch-feature';
import grantKyc from '@/pages/api/grant-application/kyc/verify-completion';
import addTranche from '@/pages/api/sponsor-dashboard/grants/add-tranche';
import verifyExternalPayment from '@/pages/api/sponsor-dashboard/listings/verify-external-payment';
import addPayment from '@/pages/api/sponsor-dashboard/submission/add-payment';
import submissionKyc from '@/pages/api/submission/kyc/verify-completion';

import { createPayment } from '@/features/listings/utils/createPayment';

function pagesResponse(): NextApiResponse & { payload: unknown } {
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
  return response as unknown as NextApiResponse & { payload: unknown };
}

async function expectPagesDisabled(handler: NextApiHandler): Promise<void> {
  const res = pagesResponse();
  await handler({} as never, res);
  expect(res.statusCode).toBe(503);
  expect(res.payload).toEqual(FEATURE_DISABLED);
}

async function expectAppDisabled(
  post: (request: NextRequest) => Promise<Response>,
): Promise<void> {
  const response = await post(
    new NextRequest('http://localhost/api', { method: 'POST' }),
  );
  expect(response.status).toBe(503);
  await expect(response.json()).resolves.toEqual(FEATURE_DISABLED);
}

beforeEach(() => {
  mocks.submissionFindMany.mockReset();
});

describe('disabled money and verification routes', () => {
  it('returns 503 feature_disabled from each gated handler', async () => {
    await expectAppDisabled(requestTranche);
    await expectAppDisabled(updateTrancheStatus);
    await expectAppDisabled(createSignedTransaction);
    await expectPagesDisabled(submissionKyc);
    await expectPagesDisabled(grantKyc);
    await expectPagesDisabled(addPayment);
    await expectPagesDisabled(verifyExternalPayment);
    await expectPagesDisabled(addTranche);
    expect(mocks.submissionFindMany).not.toHaveBeenCalled();
  });

  it('returns from createPayment without reading submissions', async () => {
    const result = await createPayment({ userId: 'user-1' });

    expect(result).toEqual({
      processed: 0,
      submissions: [],
      disabled: FEATURE_DISABLED,
    });
    expect(mocks.submissionFindMany).not.toHaveBeenCalled();
  });
});
