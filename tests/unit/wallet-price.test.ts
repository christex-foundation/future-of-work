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

vi.mock('@/lib/server/log', () => ({
  default: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

import { GET } from '@/app/api/wallet/price/route';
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
  return new NextRequest(url, { headers });
}

describe('GET /api/wallet/price', () => {
  it('is on the public-route list', () => {
    expect(isPublicRoute('/api/wallet/price')).toBe(true);
  });

  beforeEach(() => {
    vi.spyOn(walletPriceRateLimiter, 'limit').mockResolvedValue(allowedLimit);
  });

  afterEach(() => {
    delete process.env.VERCEL;
    vi.restoreAllMocks();
  });

  it('rejects a non-base58 mint with 400 and does not fetch', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('{}'));

    const response = await GET(priceRequest('not-a-mint!'));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: 'Invalid mint address',
    });
    expect(fetchMock).not.toHaveBeenCalled();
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
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('{}'));

    process.env.VERCEL = '1';
    const response = await GET(
      priceRequest(USDC, { 'x-vercel-forwarded-for': '203.0.113.50' }),
    );

    expect(response.status).toBe(429);
    expect(identifiers).toEqual(['203.0.113.50']);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('encodes the mint and fetches only api.jup.ag', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          So11111111111111111111111111111111111111112: { usdPrice: 150 },
        }),
        { status: 200 },
      ),
    );
    const mint = 'So11111111111111111111111111111111111111112';
    const response = await GET(priceRequest(mint));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ price: 150 });
    expect(fetchMock).toHaveBeenCalledOnce();
    const [calledUrl, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(String(calledUrl)).toBe(
      `https://api.jup.ag/price/v3?ids=${encodeURIComponent(mint)}`,
    );
    expect(new URL(String(calledUrl)).hostname).toBe('api.jup.ag');
    expect(init.redirect).toBe('error');
  });
});
