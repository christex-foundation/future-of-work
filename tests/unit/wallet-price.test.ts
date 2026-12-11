// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
  process.env.JUPITER_API_KEY = 'test-key';
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.VERCEL;
});

const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

const mocks = vi.hoisted(() => ({
  safeFetch: vi.fn(),
}));

vi.mock('@/lib/server/log', () => ({
  default: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('@/lib/server/safe-fetch', () => ({
  safeFetch: (...args: unknown[]) => mocks.safeFetch(...args),
}));

import { GET } from '@/app/api/wallet/price/route';
import { RATE_LIMIT_UNAVAILABLE } from '@/lib/rate-limit-unavailable';
import { walletPriceRateLimiter } from '@/lib/ratelimit';
import { isPublicRoute } from '@/lib/server/public-routes';

const allowedLimit = {
  success: true,
  limit: 60,
  remaining: 59,
  reset: Date.now() + 60_000,
};

function priceRequest(
  mintAddress: string | undefined,
  headers?: HeadersInit,
): NextRequest {
  const url = new URL('http://localhost/api/wallet/price');
  if (mintAddress !== undefined) {
    url.searchParams.set('mintAddress', mintAddress);
  }
  return new NextRequest(url, headers === undefined ? undefined : { headers });
}

describe('GET /api/wallet/price', () => {
  it('is on the public-route list', () => {
    expect(isPublicRoute('/api/wallet/price')).toBe(true);
  });

  beforeEach(() => {
    mocks.safeFetch.mockReset();
    vi.spyOn(walletPriceRateLimiter, 'limit').mockResolvedValue(allowedLimit);
  });

  afterEach(() => {
    delete process.env.VERCEL;
    vi.restoreAllMocks();
  });

  it('rejects a non-base58 mint with 400 and does not fetch', async () => {
    const response = await GET(priceRequest('not-a-mint!'));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: 'Invalid mint address',
    });
    expect(mocks.safeFetch).not.toHaveBeenCalled();
  });

  it('rate-limits by client IP before fetching', async () => {
    const identifiers: string[] = [];
    vi.spyOn(walletPriceRateLimiter, 'limit').mockImplementation(
      async (identifier: string) => {
        identifiers.push(identifier);
        return {
          success: false,
          limit: 60,
          remaining: 0,
          reset: Date.now() + 60_000,
        };
      },
    );

    process.env.VERCEL = '1';
    const response = await GET(
      priceRequest(USDC, { 'x-vercel-forwarded-for': '203.0.113.50' }),
    );

    expect(response.status).toBe(429);
    expect(identifiers).toEqual(['203.0.113.50']);
    expect(mocks.safeFetch).not.toHaveBeenCalled();
  });

  it('returns 503 and does not call Jupiter when the limiter is unavailable', async () => {
    vi.spyOn(walletPriceRateLimiter, 'limit').mockRejectedValue(
      new TypeError('fetch failed'),
    );

    const response = await GET(priceRequest(USDC));

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual(RATE_LIMIT_UNAVAILABLE);
    expect(mocks.safeFetch).not.toHaveBeenCalled();
  });

  it('encodes the mint and fetches only api.jup.ag', async () => {
    const mint = 'So11111111111111111111111111111111111111112';
    mocks.safeFetch.mockResolvedValue(
      new Response(
        JSON.stringify({
          [mint]: { usdPrice: 150 },
        }),
        { status: 200 },
      ),
    );
    const response = await GET(priceRequest(mint));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ price: 150 });
    expect(mocks.safeFetch).toHaveBeenCalledOnce();
    const [calledUrl, init] = mocks.safeFetch.mock.calls[0] as [
      string,
      { readonly allowHosts: readonly string[] },
    ];
    expect(calledUrl).toBe(
      `https://api.jup.ag/price/v3?ids=${encodeURIComponent(mint)}`,
    );
    expect(init.allowHosts).toEqual(['api.jup.ag']);
  });
});
