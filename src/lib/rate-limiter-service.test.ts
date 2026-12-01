import type { NextApiResponse } from 'next';
import { afterEach, describe, expect, it, vi } from 'vitest';

import logger from '@/lib/server/log';

import { RATE_LIMIT_UNAVAILABLE } from './rate-limit-unavailable';
import {
  checkAndApplyRateLimitApp,
  checkAndApplyRateLimitPages,
} from './rateLimiterService';
import type { RateLimiter } from './redis';

function throwingLimiter(onUnavailable: 'deny' | 'allow'): RateLimiter {
  return {
    onUnavailable,
    limit: () => Promise.reject(new TypeError('fetch failed')),
  };
}

function pagesResponse(): NextApiResponse {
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
  return response as unknown as NextApiResponse;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('rate limit store unavailable', () => {
  it('returns 503 when the Upstash client throws and the limiter denies', async () => {
    const calls: string[] = [];
    const record = (...args: readonly unknown[]): void => {
      calls.push(args.map((arg) => String(arg)).join(' '));
    };
    vi.spyOn(logger, 'info').mockImplementation(record);
    vi.spyOn(logger, 'error').mockImplementation(record);

    const response = await checkAndApplyRateLimitApp({
      limiter: throwingLimiter('deny'),
      identifier: 'ip:10.0.0.8',
      routeName: 'support_email_ip',
    });

    expect(response?.status).toBe(503);
    await expect(response?.json()).resolves.toEqual(RATE_LIMIT_UNAVAILABLE);
    expect(calls.join('\n')).not.toContain('10.0.0.8');
  });

  it('returns 503 from the Pages wrapper when the limiter denies', async () => {
    const res = pagesResponse();
    const allowed = await checkAndApplyRateLimitPages({
      limiter: throwingLimiter('deny'),
      identifier: 'ip:10.0.0.8',
      routeName: 'agent_claim',
      res,
    });

    expect(allowed).toBe(false);
    expect(res.statusCode).toBe(503);
    expect((res as unknown as { payload: unknown }).payload).toEqual(
      RATE_LIMIT_UNAVAILABLE,
    );
  });

  it('allows a public read and logs one warning when the limiter allows', async () => {
    const calls: string[] = [];
    const record = (...args: readonly unknown[]): void => {
      calls.push(args.map((arg) => String(arg)).join(' '));
    };
    const warn = vi.spyOn(logger, 'warn').mockImplementation(record);
    vi.spyOn(logger, 'info').mockImplementation(record);
    vi.spyOn(logger, 'error').mockImplementation(record);

    const response = await checkAndApplyRateLimitApp({
      limiter: throwingLimiter('allow'),
      identifier: '203.0.113.5',
      routeName: 'og_metadata',
    });

    expect(response).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(calls.join('\n')).not.toContain('203.0.113.5');
  });
});
