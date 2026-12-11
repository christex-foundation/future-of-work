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

function postRequest(init: {
  readonly body: BodyInit;
  readonly headers?: HeadersInit;
  readonly duplex?: boolean;
}): NextRequest {
  const headerBag = new Headers(init.headers);
  if (!headerBag.has('content-type')) {
    headerBag.set('content-type', 'application/json');
  }
  const url = `http://localhost${CLIENT_ERROR_PATH}`;
  if (init.duplex === true) {
    return new NextRequest(url, {
      method: 'POST',
      headers: headerBag,
      body: init.body,
      duplex: 'half',
    } as never);
  }
  return new NextRequest(url, {
    method: 'POST',
    headers: headerBag,
    body: init.body,
  });
}

function post(body: unknown, headers?: HeadersInit): NextRequest {
  const payload = typeof body === 'string' ? body : JSON.stringify(body);
  const headerBag = new Headers(headers);
  if (!headerBag.has('content-length')) {
    headerBag.set(
      'content-length',
      String(new TextEncoder().encode(payload).byteLength),
    );
  }
  return postRequest({ body: payload, headers: headerBag });
}

function bytesStream(
  chunks: readonly Uint8Array[],
): ReadableStream<Uint8Array> {
  let index = 0;
  return new ReadableStream({
    pull(controller) {
      const chunk = chunks[index];
      if (chunk === undefined) {
        controller.close();
        return;
      }
      index += 1;
      controller.enqueue(chunk);
    },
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
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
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
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    await expect(response.json()).resolves.toEqual({
      error: 'Payload too large',
    });
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('rejects a missing Content-Length', async () => {
    const encoder = new TextEncoder();
    const response = await POST(
      postRequest({
        body: bytesStream([encoder.encode(JSON.stringify(validBody))]),
        duplex: true,
      }),
    );
    expect(response.status).toBe(413);
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('rejects Content-Length 5000 before reading', async () => {
    const request = post(validBody, { 'content-length': '5000' });
    const bodyAccess = vi.fn();
    const originalBody = request.body;
    Object.defineProperty(request, 'body', {
      configurable: true,
      get: () => {
        bodyAccess();
        return originalBody;
      },
    });
    const textSpy = vi.spyOn(request, 'text');
    const response = await POST(request);
    expect(response.status).toBe(413);
    expect(bodyAccess).not.toHaveBeenCalled();
    expect(textSpy).not.toHaveBeenCalled();
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('cuts a stream longer than its declared length at 4097 bytes', async () => {
    const encoder = new TextEncoder();
    const response = await POST(
      postRequest({
        body: bytesStream([encoder.encode('x'.repeat(5000))]),
        headers: { 'content-length': '100' },
        duplex: true,
      }),
    );
    expect(response.status).toBe(413);
    await expect(response.json()).resolves.toEqual({
      error: 'Payload too large',
    });
    expect(logger.error).not.toHaveBeenCalled();
  });

  it("rejects 4096 'é' characters as 8192 bytes", async () => {
    const response = await POST(post('é'.repeat(CLIENT_ERROR_MAX_BYTES)));
    expect(response.status).toBe(413);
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

  it('rate-limits by client IP before reading the body', async () => {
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
    const request = post(validBody, {
      'x-vercel-forwarded-for': '203.0.113.50',
    });
    const bodyAccess = vi.fn();
    const originalBody = request.body;
    Object.defineProperty(request, 'body', {
      configurable: true,
      get: () => {
        bodyAccess();
        return originalBody;
      },
    });
    const textSpy = vi.spyOn(request, 'text');
    const response = await POST(request);

    expect(response.status).toBe(429);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(identifiers).toEqual(['ip:203.0.113.50']);
    expect(bodyAccess).not.toHaveBeenCalled();
    expect(textSpy).not.toHaveBeenCalled();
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
