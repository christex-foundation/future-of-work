// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { createHash } from 'node:crypto';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.VERCEL;
});

type AgentStatus = 'ACTIVE' | 'REVOKED';

type AgentRow = {
  readonly id: string;
  readonly userId: string;
  claimedByUserId: string | null;
  status: AgentStatus;
  readonly apiKeyPrefix: string;
};

const AGENT_ID = '11111111-1111-4111-8111-111111111111';
const OWNER_ID = 'user-1';
const AGENT_KEY = 'sk_test-revoked-key-value-never-log-me';
const AGENT_KEY_HASH = createHash('sha256').update(AGENT_KEY).digest('hex');

const state = vi.hoisted(() => ({
  session: {
    status: 200 as number,
    error: null as string | null,
    data: { userId: 'user-1', privyDid: 'did:test' } as {
      readonly userId: string;
      readonly privyDid: string;
    } | null,
  },
  agent: null as AgentRow | null,
  writeCount: 0,
}));

vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
}));

vi.mock('@/features/auth/utils/getUserSession', () => ({
  getUserSession: async () => state.session,
}));

vi.mock('@/prisma', () => ({
  prisma: {
    agent: {
      findUnique: async ({
        where,
      }: {
        readonly where: { readonly id?: string; readonly apiKeyHash?: string };
      }) => {
        if (!state.agent) {
          return null;
        }
        if (where.id !== undefined && where.id !== state.agent.id) {
          return null;
        }
        return {
          id: state.agent.id,
          userId: state.agent.userId,
          claimedByUserId: state.agent.claimedByUserId,
          status: state.agent.status,
          apiKeyPrefix: state.agent.apiKeyPrefix,
        };
      },
      updateMany: async ({
        where,
        data,
      }: {
        readonly where: {
          readonly id: string;
          readonly claimedByUserId: string;
          readonly status: AgentStatus;
        };
        readonly data: { readonly status: AgentStatus };
      }) => {
        if (
          !state.agent ||
          where.id !== state.agent.id ||
          where.claimedByUserId !== state.agent.claimedByUserId ||
          where.status !== state.agent.status
        ) {
          return { count: 0 };
        }
        state.writeCount += 1;
        state.agent.status = data.status;
        return { count: 1 };
      },
    },
  },
}));

import { POST } from '@/app/api/agents/revoke/route';
import { getAgentSession } from '@/features/auth/utils/getAgentSession';
import { PERSONAL_CACHE_CONTROL } from '@/lib/cache-control';
import { agentRevokeRateLimiter } from '@/lib/ratelimit';
import logger from '@/lib/server/log';
import { isPublicRoute } from '@/lib/server/public-routes';

const allowedLimit = {
  success: true,
  limit: 20,
  remaining: 19,
  reset: Date.now() + 600_000,
};

function ownedAgent(status: AgentStatus): AgentRow {
  return {
    id: AGENT_ID,
    userId: 'agent-user',
    claimedByUserId: OWNER_ID,
    status,
    apiKeyPrefix: AGENT_KEY.slice(0, 8),
  };
}

function post(body: unknown): NextRequest {
  return new NextRequest('http://localhost/api/agents/revoke', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

function captureLogs(): string[] {
  const calls: string[] = [];
  const record = (...args: readonly unknown[]): void => {
    calls.push(
      args
        .map((arg) => (typeof arg === 'string' ? arg : JSON.stringify(arg)))
        .join(' '),
    );
  };
  vi.spyOn(logger, 'debug').mockImplementation(record);
  vi.spyOn(logger, 'info').mockImplementation(record);
  vi.spyOn(logger, 'warn').mockImplementation(record);
  vi.spyOn(logger, 'error').mockImplementation(record);
  return calls;
}

describe('POST /api/agents/revoke', () => {
  beforeEach(() => {
    state.session = {
      status: 200,
      error: null,
      data: { userId: OWNER_ID, privyDid: 'did:test' },
    };
    state.agent = ownedAgent('ACTIVE');
    state.writeCount = 0;
    vi.spyOn(agentRevokeRateLimiter, 'limit').mockResolvedValue(allowedLimit);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('is not on the public-route list', () => {
    expect(isPublicRoute('/api/agents/revoke')).toBe(false);
  });

  it('lets the owner revoke an active agent', async () => {
    const response = await POST(post({ agentId: AGENT_ID }));
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe(PERSONAL_CACHE_CONTROL);
    expect(await response.json()).toEqual({
      agentId: AGENT_ID,
      status: 'REVOKED',
    });
    expect(state.agent?.status).toBe('REVOKED');
    expect(state.writeCount).toBe(1);
  });

  it('refuses a non-owner and writes nothing', async () => {
    state.agent = {
      ...ownedAgent('ACTIVE'),
      claimedByUserId: 'other-user',
    };
    const response = await POST(post({ agentId: AGENT_ID }));
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'Not found' });
    expect(state.agent.status).toBe('ACTIVE');
    expect(state.writeCount).toBe(0);
  });

  it('is idempotent on a second revoke', async () => {
    const first = await POST(post({ agentId: AGENT_ID }));
    expect(first.status).toBe(200);
    expect(state.writeCount).toBe(1);

    const second = await POST(post({ agentId: AGENT_ID }));
    expect(second.status).toBe(200);
    expect(second.headers.get('Cache-Control')).toBe(PERSONAL_CACHE_CONTROL);
    expect(await second.json()).toEqual({
      agentId: AGENT_ID,
      status: 'REVOKED',
    });
    expect(state.agent?.status).toBe('REVOKED');
    expect(state.writeCount).toBe(1);
  });

  it('refuses a missing user session and writes nothing', async () => {
    state.session = { status: 401, error: 'Unauthorized', data: null };
    const response = await POST(post({ agentId: AGENT_ID }));
    expect(response.status).toBe(401);
    expect(state.writeCount).toBe(0);
    expect(state.agent?.status).toBe('ACTIVE');
  });
});

describe('getAgentSession revoked key', () => {
  beforeEach(() => {
    state.agent = ownedAgent('REVOKED');
    state.writeCount = 0;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('[AC:#242/I242-14] refuses a revoked agent and logs the agent id, never the key', async () => {
    const logged = captureLogs();
    const session = await getAgentSession({
      headers: { authorization: `Bearer ${AGENT_KEY}` },
      cookies: {},
    } as never);

    expect(session).toBeNull();
    const text = logged.join('\n');
    expect(text).toContain(AGENT_ID);
    expect(text).not.toContain(AGENT_KEY);
    expect(text).not.toContain(AGENT_KEY.slice(0, 8));
    expect(text).not.toContain(AGENT_KEY_HASH);
    expect(state.writeCount).toBe(0);
  });
});
