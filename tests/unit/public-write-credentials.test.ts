// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { NextApiHandler, NextApiRequest, NextApiResponse } from 'next';
import { createHmac } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
  process.env.UNSUB_SECRET = 'test-unsub-secret';
  process.env.WEBHOOK_SECRET = 'whsec_testsecret';
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.VERCEL;
});

const rate = vi.hoisted(() => ({
  limiter: null as unknown,
  allowed: true,
}));

vi.mock('@/lib/rateLimiterService', () => ({
  checkAndApplyRateLimitPages: async (opts: {
    readonly limiter: unknown;
    readonly res: NextApiResponse;
  }) => {
    rate.limiter = opts.limiter;
    if (!rate.allowed) {
      opts.res.status(429).json({ message: 'Too many requests' });
      return false;
    }
    return true;
  },
}));

vi.mock('micro', () => ({
  buffer: async () => '{}',
}));

vi.mock('@/lib/webhook', () => ({
  webhook: {
    verify: (_payload: string, headers: Record<string, unknown>) => {
      if (!headers['svix-signature']) {
        return { ok: false, status: 401 };
      }
      return {
        ok: true,
        event: {
          type: 'email.delivered',
          data: { to: ['ada@example.com'], subject: 'hi', email_id: '1' },
        },
      };
    },
  },
}));

vi.mock('@/prisma', () => ({
  prisma: {
    unsubscribedEmail: {
      findUnique: async () => null,
      create: async () => ({ id: '1' }),
    },
    emailSettings: {
      deleteMany: async () => ({ count: 0 }),
    },
    resendLogs: {
      create: async () => ({ id: '1' }),
    },
    user: {
      create: async () => ({ id: 'user-1' }),
    },
    agent: {
      create: async () => ({ id: 'agent-1' }),
    },
    $transaction: async (run: (tx: unknown) => Promise<unknown>) => run({}),
  },
}));

import { agentRegisterRateLimiter } from '@/lib/ratelimit';
import agents from '@/pages/api/agents/index';
import unsubscribe from '@/pages/api/email/unsubscribe';
import webhook from '@/pages/api/email/webhook/index';

function pagesResponse(): NextApiResponse & {
  statusCode: number;
  payload: unknown;
} {
  const response = {
    statusCode: 200,
    payload: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: unknown) {
      this.payload = body;
      return this;
    },
    send(body: unknown) {
      this.payload = body;
      return this;
    },
    end() {
      return this;
    },
    setHeader() {
      return this;
    },
  };
  return response as unknown as NextApiResponse & {
    statusCode: number;
    payload: unknown;
  };
}

async function invoke(
  handler: NextApiHandler,
  req: object,
): Promise<{ statusCode: number; payload: unknown }> {
  const res = pagesResponse();
  await handler(req as NextApiRequest, res);
  return { statusCode: res.statusCode, payload: res.payload };
}

describe('public write credentials', () => {
  beforeEach(() => {
    rate.limiter = null;
    rate.allowed = true;
  });

  it('rejects unsubscribe when the per-recipient signature is missing', async () => {
    const result = await invoke(unsubscribe, {
      method: 'POST',
      query: {},
      body: { email: 'ada@example.com' },
    });
    expect(result.statusCode).toBe(400);
  });

  it('rejects unsubscribe when the per-recipient signature is wrong', async () => {
    const result = await invoke(unsubscribe, {
      method: 'POST',
      query: {},
      body: { email: 'ada@example.com', signature: 'deadbeef' },
    });
    expect(result.statusCode).toBe(403);
  });

  it('accepts unsubscribe with a matching HMAC', async () => {
    const email = 'ada@example.com';
    const signature = createHmac('sha256', 'test-unsub-secret')
      .update(email)
      .digest('hex');
    const result = await invoke(unsubscribe, {
      method: 'POST',
      query: {},
      body: { email, signature },
    });
    expect(result.statusCode).toBe(200);
  });

  it('rejects an unsigned email webhook', async () => {
    const result = await invoke(webhook, {
      method: 'POST',
      headers: {},
    });
    expect(result.statusCode).toBe(401);
  });

  it('applies the agent register rate cap before creating an agent', async () => {
    rate.allowed = false;
    const result = await invoke(agents, {
      method: 'POST',
      headers: {},
      body: { name: 'Bot' },
      socket: { remoteAddress: '127.0.0.1' },
    });
    expect(rate.limiter).toBe(agentRegisterRateLimiter);
    expect(result.statusCode).toBe(429);
  });
});
