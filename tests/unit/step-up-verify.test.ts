// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { NextApiHandler, NextApiRequest, NextApiResponse } from 'next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
  process.env.STEP_UP_COOKIE_SECRET = 'a'.repeat(32);
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.VERCEL;
});

const mocks = vi.hoisted(() => ({
  userId: 'did:privy:verify',
  requirePrivilegedUser: vi.fn(),
  verifyEmailStepUp: vi.fn(),
  issueStepUpCookie: vi.fn(() => 'sldtp-step-up=ok'),
  getStepUpCookieSecret: vi.fn(() => 'a'.repeat(32)),
}));

vi.mock('@/sldtp/auth', async () => {
  const { consumeStepUpVerifyLimit } = await import('@/sldtp/auth/rate-limit');
  const { systemClock } = await import('@/sldtp/auth/cookie');
  return {
    consumeStepUpVerifyLimit,
    systemClock,
    requirePrivilegedUser: mocks.requirePrivilegedUser,
    verifyEmailStepUp: mocks.verifyEmailStepUp,
    issueStepUpCookie: mocks.issueStepUpCookie,
    getStepUpCookieSecret: mocks.getStepUpCookieSecret,
  };
});

import { stepUpVerifyRateLimiter } from '@/lib/ratelimit';
import handler from '@/pages/api/me/step-up/index';

type Result = {
  statusCode: number;
  payload: unknown;
};

function privilegedAccess(userId: string) {
  return {
    ok: true as const,
    user: { id: 'admin-1', role: 'GOD', privyDid: userId },
    session: {
      userId,
      sessionId: 'sid-1',
      expiration: 1_999_999_999,
      accessToken: 'token',
    },
  };
}

async function post(body: unknown): Promise<Result> {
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
  await (handler as NextApiHandler)(
    {
      method: 'POST',
      body,
      headers: {},
      cookies: {},
    } as NextApiRequest,
    res as unknown as NextApiResponse,
  );
  return result;
}

describe('POST /api/me/step-up verify limit', () => {
  beforeEach(() => {
    mocks.userId = `did:privy:verify-${Math.random().toString(16).slice(2)}`;
    mocks.requirePrivilegedUser.mockReset();
    mocks.verifyEmailStepUp.mockReset();
    mocks.issueStepUpCookie.mockClear();
    mocks.getStepUpCookieSecret.mockClear();
    mocks.requirePrivilegedUser.mockImplementation(async () =>
      privilegedAccess(mocks.userId),
    );
    mocks.verifyEmailStepUp.mockResolvedValue({ ok: true });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('the 11th attempt from one privyDid returns 429', async () => {
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 11; attempt += 1) {
      const result = await post({ code: '123456' });
      statuses.push(result.statusCode);
    }

    expect(statuses.slice(0, 10).every((status) => status === 200)).toBe(true);
    expect(statuses[10]).toBe(429);
    expect(mocks.verifyEmailStepUp).toHaveBeenCalledTimes(10);
  });

  it('denies when the verify limiter errors', async () => {
    vi.spyOn(stepUpVerifyRateLimiter, 'limit').mockRejectedValue(
      new TypeError('fetch failed'),
    );

    const result = await post({ code: '123456' });

    expect(result.statusCode).toBe(429);
    expect(result.payload).toEqual({ error: 'rate_limited' });
    expect(mocks.verifyEmailStepUp).not.toHaveBeenCalled();
  });
});
