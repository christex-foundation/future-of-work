import type { NextApiRequest, NextApiResponse } from 'next';
import { describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
  process.env.ZEROBOUNCE_API_KEY = 'zb-test-key';
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.VERCEL;
});

const calls = vi.hoisted(() => ({
  count: 0,
  fail: false,
}));

const logged = vi.hoisted(() => ({
  messages: [] as string[],
}));

vi.mock('axios', () => ({
  default: {
    get: async () => {
      calls.count += 1;
      if (calls.fail) {
        throw new Error(
          'get failed https://api.zerobounce.net/v2/validate?api_key=zb-test-key&email=ada%40example.com',
        );
      }
      return { data: { status: 'valid' } };
    },
  },
}));

vi.mock('@/lib/server/log', () => ({
  default: {
    error: (...args: readonly unknown[]) => {
      logged.messages.push(
        args
          .map((value) =>
            value instanceof Error ? value.message : JSON.stringify(value),
          )
          .join(' '),
      );
    },
    info: () => undefined,
    warn: () => undefined,
    debug: () => undefined,
  },
}));

import handler from '@/pages/api/email/validate';

function pagesResponse(): NextApiResponse & {
  statusCode: number;
  payload: unknown;
} {
  const response = {
    statusCode: 200,
    payload: undefined as unknown,
    setHeader() {
      return this;
    },
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: unknown) {
      this.payload = body;
      return this;
    },
  };
  return response as unknown as NextApiResponse & {
    statusCode: number;
    payload: unknown;
  };
}

const request = {
  method: 'POST',
  body: { email: 'ada@example.com' },
  headers: {},
  socket: {},
} as unknown as NextApiRequest;

describe('POST /api/email/validate', () => {
  it('stops calling the paid lookup after the rate limit and does not log the key', async () => {
    calls.fail = true;
    const failed = pagesResponse();
    await handler(request, failed);
    expect(failed.statusCode).toBe(500);
    expect(logged.messages.join('\n')).not.toContain('zb-test-key');
    expect(logged.messages.join('\n')).toContain('api_key=[redacted]');

    calls.fail = false;
    for (let attempt = 0; attempt < 29; attempt += 1) {
      const response = pagesResponse();
      await handler(request, response);
      expect(response.statusCode).toBe(200);
    }

    expect(calls.count).toBe(30);

    const limited = pagesResponse();
    await handler(request, limited);
    expect(limited.statusCode).toBe(429);
    expect(calls.count).toBe(30);
  });
});
