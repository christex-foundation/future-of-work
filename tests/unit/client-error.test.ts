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

vi.mock('@/lib/server/log', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/server/log')>();
  return {
    ...actual,
    default: {
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    },
  };
});

import { POST } from '@/app/api/client-error/route';
import {
  CLIENT_ERROR_MAX_BYTES,
  CLIENT_ERROR_PATH,
} from '@/lib/client-error-report';
import { RATE_LIMIT_UNAVAILABLE } from '@/lib/rate-limit-unavailable';
import { clientErrorRateLimiter } from '@/lib/ratelimit';
import logger from '@/lib/server/log';
import { isPublicRoute } from '@/lib/server/public-routes';

const allowedLimit = {
  success: true,
  limit: 20,
  remaining: 19,
  reset: Date.now() + 60_000,
};

const validBody = {
  kind: 'error',
  name: 'TypeError',
  message: 'boom',
};

function post(body: unknown, headers?: HeadersInit): NextRequest {
  const headerBag = new Headers(headers);
  if (!headerBag.has('content-type')) {
    headerBag.set('content-type', 'application/json');
  }
  return new NextRequest(`http://localhost${CLIENT_ERROR_PATH}`, {
    method: 'POST',
    headers: headerBag,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

describe('POST /api/client-error', () => {
  it('is on the public-route list', () => {
    expect(isPublicRoute(CLIENT_ERROR_PATH)).toBe(true);
  });

  beforeEach(() => {
    vi.spyOn(clientErrorRateLimiter, 'limit').mockResolvedValue(allowedLimit);
    vi.mocked(logger.error).mockClear();
  });

  afterEach(() => {
    delete process.env.VERCEL;
    vi.restoreAllMocks();
  });

  it('returns 204 with no-store and does not echo the body', async () => {
    const response = await POST(post(validBody));
    const text = await response.text();

    expect(response.status).toBe(204);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(text).toBe('');
    expect(logger.error).toHaveBeenCalledWith('boom', {
      kind: 'error',
      name: 'TypeError',
    });
  });

  it('does not log personal-data keys', async () => {
    await POST(
      post({
        kind: 'error',
        message: 'failed for ada@example.com',
        email: 'ada@example.com',
      }),
    );
    const [message, data] = vi.mocked(logger.error).mock.calls[0] as [
      string,
      Record<string, unknown>,
    ];
    expect(message).toBe('failed for [email]');
    expect(data).toEqual({ kind: 'error', name: 'Error' });
    expect(data).not.toHaveProperty('email');
    expect(data).not.toHaveProperty('phone');
    expect(JSON.stringify(vi.mocked(logger.error).mock.calls)).not.toContain(
      'ada@example.com',
    );
  });

  it('rejects a body over the size cap', async () => {
    const response = await POST(post('x'.repeat(CLIENT_ERROR_MAX_BYTES + 1)));
    expect(response.status).toBe(413);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    await expect(response.json()).resolves.toEqual({
      error: 'Payload too large',
    });
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('rejects invalid JSON with 400 and no echo', async () => {
    const response = await POST(post('{not-json'));
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body).toEqual({ error: 'Invalid request' });
    expect(JSON.stringify(body)).not.toContain('not-json');
  });

  it('rejects a cross-site request', async () => {
    const response = await POST(
      post(validBody, { 'sec-fetch-site': 'cross-site' }),
    );
    expect(response.status).toBe(403);
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('rate-limits by client IP before parsing', async () => {
    const identifiers: string[] = [];
    vi.spyOn(clientErrorRateLimiter, 'limit').mockImplementation(
      async (identifier: string) => {
        identifiers.push(identifier);
        return {
          success: false,
          limit: 20,
          remaining: 0,
          reset: Date.now() + 60_000,
        };
      },
    );

    process.env.VERCEL = '1';
    const response = await POST(
      post(validBody, { 'x-vercel-forwarded-for': '203.0.113.50' }),
    );

    expect(response.status).toBe(429);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(identifiers).toEqual(['ip:203.0.113.50']);
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('returns 503 when the limiter is unavailable', async () => {
    vi.spyOn(clientErrorRateLimiter, 'limit').mockRejectedValue(
      new TypeError('fetch failed'),
    );

    const response = await POST(post(validBody));

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual(RATE_LIMIT_UNAVAILABLE);
  });
});
