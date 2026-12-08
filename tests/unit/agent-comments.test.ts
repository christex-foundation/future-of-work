import type { NextApiRequest, NextApiResponse } from 'next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.VERCEL;
});

const state = vi.hoisted(() => ({
  listing: {
    id: 'listing-1',
    agentAccess: 'AGENT_ALLOWED',
  } as { readonly id: string; readonly agentAccess: string } | null,
  submission: null as {
    readonly listing: { readonly id: string; readonly agentAccess: string };
  } | null,
}));

const mocks = vi.hoisted(() => ({
  createComment: vi.fn(),
  fetchComments: vi.fn(),
}));

vi.mock('@/features/auth/utils/getAgentSession', () => ({
  getAgentSession: async () => ({
    agentId: 'agent-1',
    userId: 'user-1',
    claimedByUserId: null,
  }),
}));

vi.mock('@/pages/api/comment/create', () => ({
  createComment: mocks.createComment,
}));

vi.mock('@/features/comments/utils/fetchComments', () => ({
  fetchComments: mocks.fetchComments,
}));

vi.mock('@/prisma', () => ({
  prisma: {
    bounties: {
      findUnique: async ({
        where,
      }: {
        readonly where: { readonly id: string };
      }) => (where.id === state.listing?.id ? state.listing : null),
    },
    submission: {
      findUnique: async ({
        where,
      }: {
        readonly where: { readonly id: string };
      }) => (where.id === 'sub-1' ? state.submission : null),
    },
  },
}));

import { agentCommentRateLimiter } from '@/lib/ratelimit';
import getHandler from '@/pages/api/agents/comments/[id]';
import createHandler from '@/pages/api/agents/comments/create';

function pagesResponse(): NextApiResponse & {
  statusCode: number;
  payload: unknown;
} {
  const response = {
    statusCode: 0,
    payload: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: unknown) {
      this.payload = body;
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

function createRequest(body: unknown): NextApiRequest {
  return {
    method: 'POST',
    body,
    headers: { authorization: 'Bearer test' },
    cookies: {},
    query: {},
  } as NextApiRequest;
}

describe('agent comment routes', () => {
  beforeEach(() => {
    state.listing = { id: 'listing-1', agentAccess: 'AGENT_ALLOWED' };
    state.submission = null;
    mocks.createComment.mockReset();
    mocks.fetchComments.mockReset();
    mocks.createComment.mockResolvedValue({ id: 'comment-1' });
    mocks.fetchComments.mockResolvedValue({
      count: 0,
      result: [],
      validUsernames: [],
    });
    vi.spyOn(agentCommentRateLimiter, 'limit').mockResolvedValue({
      success: true,
      limit: 120,
      remaining: 119,
      reset: Date.now() + 3_600_000,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    {
      name: 'missing listing',
      listing: null,
      body: { refId: 'missing', refType: 'BOUNTY', message: 'hi' },
      status: 404,
    },
    {
      name: 'missing submission',
      listing: null,
      body: { refId: 'sub-missing', refType: 'SUBMISSION', message: 'hi' },
      status: 404,
    },
    {
      name: 'HUMAN_ONLY listing',
      listing: { id: 'listing-1', agentAccess: 'HUMAN_ONLY' },
      body: { refId: 'listing-1', refType: 'BOUNTY', message: 'hi' },
      status: 403,
    },
    {
      name: 'POW refType',
      listing: { id: 'listing-1', agentAccess: 'AGENT_ALLOWED' },
      body: { refId: 'listing-1', refType: 'POW', message: 'hi' },
      status: 403,
    },
    {
      name: 'null byte ref',
      listing: { id: 'listing-1', agentAccess: 'AGENT_ALLOWED' },
      body: { refId: 'listing-1\0', refType: 'BOUNTY', message: 'hi' },
      status: 404,
    },
  ])('rejects $name with $status', async ({ listing, body, status }) => {
    state.listing = listing;
    const res = pagesResponse();
    await createHandler(createRequest(body) as never, res);
    expect(res.statusCode).toBe(status);
    expect(res.payload).toEqual({
      error: status === 404 ? 'Not found' : 'Forbidden',
    });
    expect(mocks.createComment).not.toHaveBeenCalled();
  });

  it('returns 403 when the submission listing is HUMAN_ONLY', async () => {
    state.submission = {
      listing: { id: 'listing-1', agentAccess: 'HUMAN_ONLY' },
    };
    const res = pagesResponse();

    await createHandler(
      createRequest({
        refId: 'sub-1',
        refType: 'SUBMISSION',
        message: 'hi',
      }) as never,
      res,
    );

    expect(res.statusCode).toBe(403);
    expect(res.payload).toEqual({ error: 'Forbidden' });
    expect(mocks.createComment).not.toHaveBeenCalled();
  });

  it('creates a comment on an agent-allowed submission', async () => {
    state.submission = {
      listing: { id: 'listing-9', agentAccess: 'AGENT_ALLOWED' },
    };
    const res = pagesResponse();
    const body = { refId: 'sub-1', refType: 'SUBMISSION', message: 'hi' };
    await createHandler(createRequest(body) as never, res);
    expect(res.statusCode).toBe(200);
    expect(mocks.createComment).toHaveBeenCalledTimes(1);
  });

  it('creates a comment when the listing allows agents', async () => {
    const res = pagesResponse();
    const body = { refId: 'listing-1', refType: 'BOUNTY', message: 'hi' };
    await createHandler(createRequest(body) as never, res);
    expect(res.statusCode).toBe(200);
    expect(mocks.createComment).toHaveBeenCalledWith('user-1', body, {
      logPrefix: 'AgentComment',
    });
  });

  it('creates a comment when the listing is AGENT_ONLY', async () => {
    state.listing = { id: 'listing-1', agentAccess: 'AGENT_ONLY' };
    const res = pagesResponse();
    const body = {
      refId: 'listing-1',
      refType: 'BOUNTY',
      message: 'hi',
    };

    await createHandler(createRequest(body) as never, res);

    expect(res.statusCode).toBe(200);
    expect(mocks.createComment).toHaveBeenCalledTimes(1);
  });

  it.each([
    { name: 'missing ref', listing: null, id: 'missing', status: 404 },
    {
      name: 'HUMAN_ONLY listing',
      listing: { id: 'listing-1', agentAccess: 'HUMAN_ONLY' },
      id: 'listing-1',
      status: 403,
    },
    {
      name: 'null byte ref',
      listing: { id: 'listing-1', agentAccess: 'AGENT_ALLOWED' },
      id: 'listing-1\0',
      status: 404,
    },
  ])('GET rejects $name with $status', async ({ listing, id, status }) => {
    state.listing = listing;
    const res = pagesResponse();
    await getHandler(
      {
        method: 'GET',
        headers: { authorization: 'Bearer test' },
        cookies: {},
        query: { id },
      } as never,
      res,
    );
    expect(res.statusCode).toBe(status);
    expect(res.payload).toEqual({
      error: status === 404 ? 'Not found' : 'Forbidden',
    });
    expect(mocks.fetchComments).not.toHaveBeenCalled();
  });

  it('returns comments for a submission ref when the listing allows agents', async () => {
    state.listing = null;
    state.submission = {
      listing: { id: 'listing-9', agentAccess: 'AGENT_ALLOWED' },
    };
    const res = pagesResponse();
    await getHandler(
      {
        method: 'GET',
        headers: { authorization: 'Bearer test' },
        cookies: {},
        query: { id: 'sub-1' },
      } as never,
      res,
    );
    expect(res.statusCode).toBe(200);
    expect(res.payload).toEqual({
      count: 0,
      result: [],
      validUsernames: [],
    });
  });

  it('returns 429 when the agent comment limiter rejects', async () => {
    vi.spyOn(agentCommentRateLimiter, 'limit').mockResolvedValue({
      success: false,
      limit: 120,
      remaining: 0,
      reset: Date.now() + 3_600_000,
    });
    const res = pagesResponse();
    await createHandler(
      createRequest({
        refId: 'listing-1',
        refType: 'BOUNTY',
        message: 'hi',
      }) as never,
      res,
    );
    expect(res.statusCode).toBe(429);
    expect(mocks.createComment).not.toHaveBeenCalled();
  });

  it('does not rate limit GET', async () => {
    vi.spyOn(agentCommentRateLimiter, 'limit').mockResolvedValue({
      success: false,
      limit: 120,
      remaining: 0,
      reset: Date.now() + 3_600_000,
    });
    const res = pagesResponse();
    await getHandler(
      {
        method: 'GET',
        headers: { authorization: 'Bearer test' },
        cookies: {},
        query: { id: 'listing-1' },
      } as never,
      res,
    );
    expect(res.statusCode).toBe(200);
    expect(mocks.fetchComments).toHaveBeenCalledTimes(1);
  });
});
