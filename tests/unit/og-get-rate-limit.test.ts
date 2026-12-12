// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.VERCEL;
});

vi.mock('@/lib/server/log', () => ({
  default: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

import { GET } from '@/app/api/og/get/route';
import { ogMetadataRateLimiter } from '@/lib/ratelimit';

function ogRequest(headers: HeadersInit): NextRequest {
  return new NextRequest('http://localhost/api/og/get', { headers });
}

function retryAfterSeconds(response: Response): number {
  const value = response.headers.get('retry-after');
  expect(value).toMatch(/^[1-9]\d*$/);
  return Number(value);
}

describe('GET /api/og/get rate limit', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-01T00:00:00.000Z'));
    process.env.VERCEL = '1';
  });

  afterEach(() => {
    vi.setSystemTime(new Date('2026-06-01T00:02:00.000Z'));
    delete process.env.VERCEL;
    vi.useRealTimers();
  });

  const sixtyFirstRequestReturns429 = async (
    clientIp: string,
  ): Promise<void> => {
    const headers = { 'x-vercel-forwarded-for': clientIp };
    const statuses: number[] = [];
    let limited: Response | undefined;
    for (let attempt = 0; attempt < 61; attempt += 1) {
      const response = await GET(ogRequest(headers));
      statuses.push(response.status);
      limited = response;
    }

    expect(statuses.slice(0, 60).every((status) => status !== 429)).toBe(true);
    expect(limited?.status).toBe(429);
    expect(limited).toBeDefined();
    expect(limited && retryAfterSeconds(limited)).toBe(60);
  };

  it('[AC:I256-4] the 61st request from one client returns 429 with Retry-After', () =>
    sixtyFirstRequestReturns429('198.51.100.61'));
  it('[AC:I256-5] the 61st request from one client returns 429 with Retry-After', () =>
    sixtyFirstRequestReturns429('198.51.100.161'));

  const spoofedRealIpKeepsBucket = async (clientIp: string): Promise<void> => {
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 61; attempt += 1) {
      const response = await GET(
        ogRequest({
          'x-vercel-forwarded-for': clientIp,
          'x-real-ip': `203.0.113.${(attempt % 250) + 1}`,
        }),
      );
      statuses.push(response.status);
    }

    expect(statuses[60]).toBe(429);
  };

  it('[AC:I256-4] does not change the bucket when x-real-ip is spoofed', () =>
    spoofedRealIpKeepsBucket('198.51.100.62'));
  it('[AC:I256-5] does not change the bucket when x-real-ip is spoofed', () =>
    spoofedRealIpKeepsBucket('198.51.100.162'));

  const onlySpoofedRealIpSharesBucket = async (): Promise<void> => {
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 61; attempt += 1) {
      const response = await GET(
        ogRequest({
          'x-real-ip': `203.0.113.${(attempt % 250) + 1}`,
        }),
      );
      statuses.push(response.status);
    }

    expect(statuses[60]).toBe(429);
  };

  it(
    '[AC:I256-4] uses one shared bucket when only spoofed x-real-ip values are present',
    onlySpoofedRealIpSharesBucket,
  );
  it(
    '[AC:I256-5] uses one shared bucket when only spoofed x-real-ip values are present',
    onlySpoofedRealIpSharesBucket,
  );

  it('does not return 400 when the rate-limit store throws', async () => {
    const spy = vi
      .spyOn(ogMetadataRateLimiter, 'limit')
      .mockRejectedValue(new TypeError('fetch failed'));
    try {
      const response = await GET(
        ogRequest({ 'x-vercel-forwarded-for': '198.51.100.70' }),
      );
      expect(response.status).toBe(503);
    } finally {
      spy.mockRestore();
    }
  });
});
