import type { NextApiRequest, NextApiResponse } from 'next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.VERCEL;
});

const fetchMock = vi.hoisted(() => vi.fn());

vi.mock('@/utils/safeRemoteFetch', () => ({
  safeRemoteFetch: (input: unknown, options: unknown) =>
    fetchMock(input, options),
}));

import {
  API_DEFAULT_CACHE_CONTROL,
  PUBLIC_API_CACHE_CONTROL,
} from '@/lib/cache-control';
import handler from '@/pages/api/token-icon';

function pagesResponse(): NextApiResponse & {
  statusCode: number;
  body: unknown;
  headers: Record<string, string>;
} {
  const response = {
    statusCode: 0,
    body: undefined as unknown,
    headers: {} as Record<string, string>,
    setHeader(name: string, value: string) {
      this.headers[name] = value;
      return this;
    },
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    end() {
      return this;
    },
    send(body: unknown) {
      this.body = body;
      if (this.statusCode === 0) this.statusCode = 200;
      return this;
    },
  };
  return response as unknown as NextApiResponse & {
    statusCode: number;
    body: unknown;
    headers: Record<string, string>;
  };
}

describe('GET /api/token-icon', () => {
  beforeEach(() => {
    fetchMock.mockReset();
  });

  it('does not return an SVG document from the application origin', async () => {
    fetchMock.mockResolvedValue(
      new Response(
        '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
        {
          status: 200,
          headers: { 'content-type': 'image/svg+xml' },
        },
      ),
    );
    const response = pagesResponse();

    await handler(
      {
        method: 'GET',
        query: { url: 'https://cdn.example/icon.svg' },
      } as unknown as NextApiRequest,
      response,
    );

    expect(response.statusCode).toBe(415);
    expect(response.body).toBeUndefined();
    expect(response.headers['Content-Type']).toBeUndefined();
    expect(response.headers['Cache-Control']).toBe(API_DEFAULT_CACHE_CONTROL);
    expect(response.headers['Cache-Control']).not.toMatch(/\bpublic\b/);
  });

  it('returns a png with the media type and without header parameters', async () => {
    const bytes = Buffer.from([137, 80, 78, 71]);
    fetchMock.mockResolvedValue(
      new Response(bytes, {
        status: 200,
        headers: { 'content-type': 'image/png; charset=utf-8' },
      }),
    );
    const response = pagesResponse();

    await handler(
      {
        method: 'GET',
        query: { url: 'https://cdn.example/icon.png' },
      } as unknown as NextApiRequest,
      response,
    );

    expect(response.statusCode).toBe(200);
    expect(response.headers['Content-Type']).toBe('image/png');
    expect(response.headers['X-Content-Type-Options']).toBe('nosniff');
    expect(response.headers['Cache-Control']).toBe(PUBLIC_API_CACHE_CONTROL);
    expect(Buffer.isBuffer(response.body)).toBe(true);
  });

  it('[AC:P12] a non-200 token-icon response is private, no-store', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 502 }));
    const response = pagesResponse();

    await handler(
      {
        method: 'GET',
        query: { url: 'https://cdn.example/missing.png' },
      } as unknown as NextApiRequest,
      response,
    );

    expect(response.statusCode).toBe(404);
    expect(response.headers['Cache-Control']).toBe(API_DEFAULT_CACHE_CONTROL);
    expect(response.headers['Cache-Control']).not.toMatch(/\bpublic\b/);
  });
});
