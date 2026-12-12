// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { NextApiHandler, NextApiRequest, NextApiResponse } from 'next';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
  process.env.STEP_UP_COOKIE_SECRET = 'a'.repeat(32);
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.VERCEL;
});

type UserRow = {
  readonly id: string;
  readonly role: string;
  readonly privyDid: string;
  readonly isBlocked: boolean;
};

type TokenClaims = {
  readonly user_id: string;
  readonly session_id: string;
  readonly expiration: number;
};

const state = vi.hoisted(() => ({
  user: null as UserRow | null,
  claims: null as TokenClaims | null,
}));

const sideEffects = vi.hoisted(() => ({
  consumeStepUpInitLimit: vi.fn(),
  consumeStepUpVerifyLimit: vi.fn(),
  initEmailStepUp: vi.fn(),
  verifyEmailStepUp: vi.fn(),
}));

vi.mock('@/lib/privy', () => ({
  privy: {
    utils: () => ({
      auth: () => ({
        verifyAuthToken: async () => {
          if (state.claims === null) {
            throw new Error('missing');
          }
          return state.claims;
        },
      }),
    }),
  },
}));

vi.mock('@/lib/server/data/privileged-users', () => ({
  findUserForPrivilegedAuth: async () => state.user,
}));

vi.mock('@/sldtp/auth/rate-limit', () => ({
  consumeStepUpInitLimit: sideEffects.consumeStepUpInitLimit,
  consumeStepUpVerifyLimit: sideEffects.consumeStepUpVerifyLimit,
}));

vi.mock('@/sldtp/auth/privy-mfa', () => ({
  initEmailStepUp: sideEffects.initEmailStepUp,
  verifyEmailStepUp: sideEffects.verifyEmailStepUp,
}));

import { POST as initPost } from '@/app/api/me/step-up/init/route';
import verifyHandler from '@/pages/api/me/step-up/index';

type Result = {
  statusCode: number;
  payload: unknown;
};

const talentUser: UserRow = {
  id: 'talent-1',
  role: 'USER',
  privyDid: 'did:privy:talent',
  isBlocked: false,
};

const businessUser: UserRow = {
  id: 'biz-1',
  role: 'USER',
  privyDid: 'did:privy:biz',
  isBlocked: false,
};

const adminUser: UserRow = {
  id: 'admin-1',
  role: 'ADMIN',
  privyDid: 'did:privy:admin',
  isBlocked: false,
};

function signIn(user: UserRow): void {
  state.user = user;
  state.claims = {
    user_id: user.privyDid,
    session_id: 'sid-1',
    expiration: 1_999_999_999,
  };
}

const OMIT_BODY = Symbol('omit-body');

async function postInit(
  body: unknown | typeof OMIT_BODY = OMIT_BODY,
): Promise<Result> {
  const headers = new Headers({ authorization: 'Bearer token' });
  const url = 'http://localhost/api/me/step-up/init';
  let request: NextRequest;
  if (body === OMIT_BODY) {
    request = new NextRequest(url, { method: 'POST', headers });
  } else if (typeof body === 'string') {
    request = new NextRequest(url, { method: 'POST', headers, body });
  } else {
    headers.set('content-type', 'application/json');
    request = new NextRequest(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
  }
  const response = await initPost(request);
  const text = await response.text();
  return {
    statusCode: response.status,
    payload: text.length === 0 ? undefined : (JSON.parse(text) as unknown),
  };
}

async function postVerify(body: unknown): Promise<Result> {
  const result: Result = { statusCode: 0, payload: undefined };
  const res = {
    status(code: number) {
      result.statusCode = code;
      return this;
    },
    json(body: unknown) {
      result.payload = body;
      return this;
    },
    setHeader() {
      return this;
    },
    end() {
      return this;
    },
  };
  await (verifyHandler as NextApiHandler)(
    {
      method: 'POST',
      body,
      headers: { authorization: 'Bearer token' },
      cookies: {},
    } as NextApiRequest,
    res as unknown as NextApiResponse,
  );
  return result;
}

function expectForbidden(result: Result): void {
  expect(result.statusCode).toBe(403);
  expect(result.payload).toEqual({ error: 'forbidden' });
  expect(sideEffects.consumeStepUpInitLimit).not.toHaveBeenCalled();
  expect(sideEffects.consumeStepUpVerifyLimit).not.toHaveBeenCalled();
  expect(sideEffects.initEmailStepUp).not.toHaveBeenCalled();
  expect(sideEffects.verifyEmailStepUp).not.toHaveBeenCalled();
}

describe('step-up routes refuse talent and business accounts', () => {
  beforeEach(() => {
    state.user = null;
    state.claims = null;
    sideEffects.consumeStepUpInitLimit.mockReset();
    sideEffects.consumeStepUpVerifyLimit.mockReset();
    sideEffects.initEmailStepUp.mockReset();
    sideEffects.verifyEmailStepUp.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const learnerInitForbidden = async (): Promise<void> => {
    signIn(talentUser);
    expectForbidden(await postInit({}));
  };

  it(
    '[AC:#316/I316-4] returns 403 for a learner on POST /api/me/step-up/init',
    learnerInitForbidden,
  );
  it(
    '[AC:#127/S5] returns 403 for a learner on POST /api/me/step-up/init',
    learnerInitForbidden,
  );

  it('[AC:#316/I316-4] returns 403 for a learner on POST /api/me/step-up/init with an empty-string body', async () => {
    signIn(talentUser);
    expectForbidden(await postInit(''));
  });

  it('[AC:#316/I316-4] returns 403 for a learner on POST /api/me/step-up/init with no body', async () => {
    signIn(talentUser);
    expectForbidden(await postInit());
  });

  const businessInitForbidden = async (): Promise<void> => {
    signIn(businessUser);
    expectForbidden(await postInit({}));
  };

  it(
    '[AC:#316/I316-4] returns 403 for a business member on POST /api/me/step-up/init',
    businessInitForbidden,
  );
  it(
    '[AC:#127/S5] returns 403 for a business member on POST /api/me/step-up/init',
    businessInitForbidden,
  );

  it('[AC:#316/I316-4] returns 403 for a business member on POST /api/me/step-up/init with an empty-string body', async () => {
    signIn(businessUser);
    expectForbidden(await postInit(''));
  });

  it('[AC:#316/I316-4] returns 403 for a business member on POST /api/me/step-up/init with no body', async () => {
    signIn(businessUser);
    expectForbidden(await postInit());
  });

  it('returns 401 for an unauthenticated POST /api/me/step-up/init with no body', async () => {
    const result = await postInit();
    expect(result.statusCode).toBe(401);
    expect(result.statusCode).not.toBe(400);
    expect(result.payload).toEqual({ error: 'unauthorized' });
    expect(sideEffects.consumeStepUpInitLimit).not.toHaveBeenCalled();
    expect(sideEffects.initEmailStepUp).not.toHaveBeenCalled();
  });

  it('returns 200 for an admin POST /api/me/step-up/init with no body', async () => {
    signIn(adminUser);
    sideEffects.consumeStepUpInitLimit.mockResolvedValue({ success: true });
    sideEffects.initEmailStepUp.mockResolvedValue({ ok: true });

    const result = await postInit();

    expect(result.statusCode).toBe(200);
    expect(result.payload).toEqual({ ok: true });
    expect(sideEffects.initEmailStepUp).toHaveBeenCalledTimes(1);
  });

  const learnerVerifyForbidden = async (): Promise<void> => {
    signIn(talentUser);
    expectForbidden(await postVerify({ code: '123456' }));
  };

  it(
    '[AC:#316/I316-4] returns 403 for a learner on POST /api/me/step-up',
    learnerVerifyForbidden,
  );
  it(
    '[AC:#127/S5] returns 403 for a learner on POST /api/me/step-up',
    learnerVerifyForbidden,
  );

  const businessVerifyForbidden = async (): Promise<void> => {
    signIn(businessUser);
    expectForbidden(await postVerify({ code: '123456' }));
  };

  it(
    '[AC:#316/I316-4] returns 403 for a business member on POST /api/me/step-up',
    businessVerifyForbidden,
  );
  it(
    '[AC:#127/S5] returns 403 for a business member on POST /api/me/step-up',
    businessVerifyForbidden,
  );
});
