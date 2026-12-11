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

const mocks = vi.hoisted(() => ({
  createUser: vi.fn(),
  createAgent: vi.fn(),
  allocateUsername: vi.fn(),
}));

vi.mock('@/prisma', () => ({
  prisma: {
    $transaction: async (
      run: (tx: {
        readonly user: { readonly create: typeof mocks.createUser };
        readonly agent: { readonly create: typeof mocks.createAgent };
      }) => Promise<unknown>,
    ) =>
      run({
        user: { create: mocks.createUser },
        agent: { create: mocks.createAgent },
      }),
  },
}));

vi.mock('@/features/talent/utils/generateUniqueRandomUsername', () => ({
  generateUniqueRandomUsername: mocks.allocateUsername,
}));

import { GET, POST } from '@/app/api/agents/route';
import { PERSONAL_CACHE_CONTROL } from '@/lib/cache-control';
import { agentRegisterRateLimiter } from '@/lib/ratelimit';
import logger from '@/lib/server/log';
import { isPublicRoute } from '@/lib/server/public-routes';

const allowedLimit = {
  success: true,
  limit: 60,
  remaining: 59,
  reset: Date.now() + 3_600_000,
};

function post(body: unknown, headers?: HeadersInit): NextRequest {
  const headerBag = new Headers(headers);
  if (!headerBag.has('content-type')) {
    headerBag.set('content-type', 'application/json');
  }
  return new NextRequest('http://localhost/api/agents', {
    method: 'POST',
    headers: headerBag,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

describe('POST /api/agents', () => {
  beforeEach(() => {
    mocks.createUser.mockReset();
    mocks.createAgent.mockReset();
    mocks.allocateUsername.mockReset();
    mocks.createUser.mockResolvedValue({ id: 'user-1' });
    mocks.createAgent.mockResolvedValue({
      id: 'agent-1',
      name: 'QA Synthetic Agent',
      userId: 'user-1',
    });
    mocks.allocateUsername.mockResolvedValue('qa-agent-1');
    vi.spyOn(agentRegisterRateLimiter, 'limit').mockResolvedValue(allowedLimit);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('is on the public-route list', () => {
    expect(isPublicRoute('/api/agents')).toBe(true);
  });

  it('[AC:I242-1] POST /api/agents registers an agent', async () => {
    const response = await POST(post({ name: 'QA Synthetic Agent' }));
    expect(response.status).toBe(201);
    expect(response.headers.get('Cache-Control')).toBe(PERSONAL_CACHE_CONTROL);
    const body = (await response.json()) as {
      readonly agentId: string;
      readonly userId: string;
      readonly name: string;
      readonly username: string;
      readonly apiKey: string;
      readonly claimCode: string;
    };
    expect(body.agentId).toBe('agent-1');
    expect(body.userId).toBe('user-1');
    expect(body.name).toBe('QA Synthetic Agent');
    expect(body.username).toBe('qa-agent-1');
    expect(body.apiKey.startsWith('sk_')).toBe(true);
    expect(body.claimCode.length).toBeGreaterThan(7);
    expect(mocks.createUser).toHaveBeenCalledTimes(1);
    expect(mocks.createAgent).toHaveBeenCalledTimes(1);
  });

  it('refuses a name that is too short', async () => {
    const response = await POST(post({ name: 'A' }));
    expect(response.status).toBe(400);
    expect(mocks.createUser).not.toHaveBeenCalled();
  });

  it('returns 429 when the register cap is hit', async () => {
    vi.spyOn(agentRegisterRateLimiter, 'limit').mockResolvedValue({
      success: false,
      limit: 60,
      remaining: 0,
      reset: Date.now() + 3_600_000,
    });
    const response = await POST(post({ name: 'QA Synthetic Agent' }));
    expect(response.status).toBe(429);
    expect(response.headers.get('Cache-Control')).toBe(PERSONAL_CACHE_CONTROL);
    expect(mocks.createUser).not.toHaveBeenCalled();
  });

  it('does not log the api key or claim code', async () => {
    const calls: string[] = [];
    const record = (...args: readonly unknown[]): void => {
      calls.push(args.map((arg) => String(arg)).join(' '));
    };
    vi.spyOn(logger, 'debug').mockImplementation(record);
    vi.spyOn(logger, 'info').mockImplementation(record);
    vi.spyOn(logger, 'warn').mockImplementation(record);
    vi.spyOn(logger, 'error').mockImplementation(record);

    const response = await POST(post({ name: 'QA Synthetic Agent' }));
    const body = (await response.json()) as {
      readonly apiKey: string;
      readonly claimCode: string;
    };
    const logged = calls.join('\n');
    expect(logged).not.toContain(body.apiKey);
    expect(logged).not.toContain(body.claimCode);
  });
});

describe('GET /api/agents', () => {
  it('describes the register method', async () => {
    const response = await GET(
      new NextRequest('http://localhost/api/agents', { method: 'GET' }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe(PERSONAL_CACHE_CONTROL);
    const body = (await response.json()) as { readonly register: string };
    expect(body.register).toBe('POST /api/agents');
  });
});
