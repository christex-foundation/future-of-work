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

function rejectingLimiter(reset: number): RateLimiter {
  return {
    onUnavailable: 'deny',
    limit: () =>
      Promise.resolve({
        success: false,
        limit: 60,
        remaining: 0,
        reset,
      }),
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
  vi.useRealTimers();
});

describe('rate limit exceeded', () => {
  const returns429WithRetryAfter = async (): Promise<void> => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-01T00:00:00.000Z'));
    const reset = Date.parse('2026-06-01T00:01:00.000Z');

    const response = await checkAndApplyRateLimitApp({
      limiter: rejectingLimiter(reset),
      identifier: '203.0.113.10',
      routeName: 'og_metadata',
    });

    expect(response?.status).toBe(429);
    expect(response?.headers.get('retry-after')).toBe('60');
    await expect(response?.json()).resolves.toMatchObject({ retryAfter: 60 });
    vi.useRealTimers();
  };

  it(
    '[AC:I256-3] returns 429 with Retry-After seconds until reset',
    returns429WithRetryAfter,
  );
  it(
    '[AC:S6] returns 429 with Retry-After seconds until reset',
    returns429WithRetryAfter,
  );

  it('does not map a missing identifier to 400', async () => {
    let seen = '';
    const limiter: RateLimiter = {
      onUnavailable: 'deny',
      limit: async (identifier) => {
        seen = identifier;
        return {
          success: true,
          limit: 60,
          remaining: 59,
          reset: Date.now() + 60_000,
        };
      },
    };

    const response = await checkAndApplyRateLimitApp({
      limiter,
      identifier: '',
      routeName: 'og_metadata',
    });

    expect(response).toBeNull();
    expect(seen).toBe('unknown');
  });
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
