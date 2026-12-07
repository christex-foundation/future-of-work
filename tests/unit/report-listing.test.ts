import { NextRequest } from 'next/server';
import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import logger from '@/lib/server/log';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.VERCEL;
});

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  findFirst: vi.fn(),
  listingFindFirst: vi.fn(),
}));

vi.mock('@/prisma', () => ({
  prisma: {
    report: {
      create: mocks.create,
      findFirst: mocks.findFirst,
    },
    bounties: {
      findFirst: mocks.listingFindFirst,
    },
  },
}));

vi.mock('axios', () => ({
  default: {
    post: vi.fn(),
    get: vi.fn(),
    create: vi.fn(),
  },
}));

import axios from 'axios';

import { POST } from '@/app/api/report-listing/route';
import { reportListingRateLimiter } from '@/lib/ratelimit';
import { isPublicRoute } from '@/lib/server/public-routes';

const validBody = {
  listingId: 'listing-1',
  reasonTitle: 'Spam',
  userEmail: 'ada@example.com',
  reasonSubtext: 'Copied work',
};

const allowedLimit = {
  success: true,
  limit: 5,
  remaining: 4,
  reset: Date.now() + 3_600_000,
};

function post(body: unknown, headers?: HeadersInit): NextRequest {
  const headerBag = new Headers(headers);
  if (!headerBag.has('content-type')) {
    headerBag.set('content-type', 'application/json');
  }
  return new NextRequest('http://localhost/api/report-listing', {
    method: 'POST',
    headers: headerBag,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

describe('POST /api/report-listing', () => {
  it('is on the public-route list', () => {
    expect(isPublicRoute('/api/report-listing')).toBe(true);
  });

  beforeEach(() => {
    mocks.create.mockReset();
    mocks.findFirst.mockReset();
    mocks.listingFindFirst.mockReset();
    mocks.create.mockResolvedValue({ id: 'report-1' });
    mocks.findFirst.mockResolvedValue(null);
    mocks.listingFindFirst.mockResolvedValue({
      id: 'listing-1',
      title: 'A listing',
      slug: 'a-listing',
      type: 'bounty',
    });
    vi.spyOn(reportListingRateLimiter, 'limit').mockResolvedValue(allowedLimit);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response());
  });

  afterEach(() => {
    delete process.env.VERCEL;
    vi.restoreAllMocks();
  });

  it('stores one LISTING report and makes no network call', async () => {
    const identifiers: string[] = [];
    vi.spyOn(reportListingRateLimiter, 'limit').mockImplementation(
      async (identifier: string) => {
        identifiers.push(identifier);
        return allowedLimit;
      },
    );
    const calls: string[] = [];
    const record = (...args: readonly unknown[]): void => {
      calls.push(args.map((arg) => String(arg)).join(' '));
    };
    vi.spyOn(logger, 'debug').mockImplementation(record);
    vi.spyOn(logger, 'info').mockImplementation(record);
    vi.spyOn(logger, 'warn').mockImplementation(record);
    vi.spyOn(logger, 'error').mockImplementation(record);

    process.env.VERCEL = '1';
    const response = await POST(
      post(
        {
          ...validBody,
          userEmail: 'Ada@Example.com',
          listingTitle: 'Spoofed title',
          listingUrl: 'https://evil.example/phish',
        },
        { 'x-vercel-forwarded-for': '203.0.113.50' },
      ),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      message: 'Report notification sent successfully.',
    });
    expect(mocks.create).toHaveBeenCalledTimes(1);
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          kind: 'LISTING',
          reporterEmail: 'ada@example.com',
          listingTitle: 'A listing',
          listingUrl: 'http://localhost:3000/earn/listing/a-listing/',
          listingType: 'bounty',
          reason: 'Spam',
          details: 'Copied work',
          userId: null,
        }),
      }),
    );
    const emailKey = createHash('sha256')
      .update('ada@example.com')
      .digest('hex');
    expect(identifiers).toEqual([
      'ip:203.0.113.50',
      'listing:listing-1',
      `email:${emailKey}`,
    ]);
    const logged = calls.join('\n');
    expect(logged).not.toContain('Ada@Example.com');
    expect(logged).not.toContain('ada@example.com');
    expect(logged).not.toContain('203.0.113.50');
    expect(mocks.listingFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'listing-1',
          isPublished: true,
          isPrivate: false,
          isActive: true,
          isArchived: false,
        },
      }),
    );
    expect(axios.post).not.toHaveBeenCalled();
    expect(axios.get).not.toHaveBeenCalled();
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it.each([
    { listingId: '', userEmail: 'ada@example.com', reasonTitle: 'Spam' },
    {
      listingId: 'listing-1',
      userEmail: 'not-an-email',
      reasonTitle: 'Spam',
    },
    {
      listingId: 'listing-1',
      userEmail: 'ada@example.com',
      reasonTitle: 'x'.repeat(256),
    },
    {
      listingTitle: 'A listing',
      listingUrl: 'https://example.com/earn/listing/a-listing',
      reasonTitle: 'Spam',
      userEmail: 'ada@example.com',
    },
    {
      listingId: 'listing-1',
      userEmail: `${'a'.repeat(250)}@example.com`,
      reasonTitle: 'Spam',
    },
    {
      listingId: 'listing-1',
      userEmail: 'ada@example.com',
      reasonTitle: 'Spam\0x',
    },
    {
      listingId: 'listing-1\0',
      userEmail: 'ada@example.com',
      reasonTitle: 'Spam',
    },
  ])('returns 400 without details for invalid input %#', async (body) => {
    const response = await POST(post(body));
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: 'Invalid request',
    });
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('returns 400 for malformed JSON', async () => {
    const response = await POST(
      post('{', { 'content-type': 'application/json' }),
    );
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: 'Invalid request',
    });
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it.each(['unpublished', 'private', 'missing'] as const)(
    'returns 400 for a %s listing without listing or email buckets',
    async () => {
      const identifiers: string[] = [];
      vi.spyOn(reportListingRateLimiter, 'limit').mockImplementation(
        async (identifier: string) => {
          identifiers.push(identifier);
          return allowedLimit;
        },
      );
      mocks.listingFindFirst.mockResolvedValue(null);
      const response = await POST(post(validBody));
      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toEqual({
        error: 'Invalid request',
      });
      expect(mocks.create).not.toHaveBeenCalled();
      expect(identifiers).toEqual(['ip:unknown']);
    },
  );

  it('returns 200 without inserting a duplicate within the window', async () => {
    mocks.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'report-1' });

    const first = await POST(post(validBody));
    const second = await POST(post(validBody));

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    await expect(second.json()).resolves.toEqual({
      ok: true,
      message: 'Report notification sent successfully.',
    });
    expect(mocks.create).toHaveBeenCalledTimes(1);

    const recorded = mocks.findFirst.mock.calls[1]?.[0] as
      | {
          readonly where: {
            readonly createdAt: { readonly gte: Date };
          };
        }
      | undefined;
    expect(recorded?.where).toMatchObject({
      kind: 'LISTING',
      reporterEmail: 'ada@example.com',
      reason: 'Spam',
      details: 'Copied work',
      listingUrl: 'http://localhost:3000/earn/listing/a-listing/',
    });
    const gte = recorded?.where.createdAt.gte;
    expect(gte).toBeInstanceOf(Date);
    if (gte instanceof Date) {
      const ageMs = Date.now() - gte.getTime();
      expect(ageMs).toBeGreaterThan(23 * 60 * 60 * 1000);
      expect(ageMs).toBeLessThan(25 * 60 * 60 * 1000);
    }
  });

  it('stores a second report when the details differ', async () => {
    const first = await POST(post(validBody));
    const second = await POST(
      post({ ...validBody, reasonSubtext: 'A phishing link' }),
    );

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(mocks.create).toHaveBeenCalledTimes(2);
    expect(mocks.findFirst.mock.calls[1]?.[0]).toMatchObject({
      where: {
        reason: 'Spam',
        details: 'A phishing link',
      },
    });
  });

  it('returns 429 when the IP limiter rejects', async () => {
    vi.spyOn(reportListingRateLimiter, 'limit').mockResolvedValue({
      success: false,
      limit: 5,
      remaining: 0,
      reset: Date.now() + 3_600_000,
    });
    const response = await POST(post({ listingId: '' }));
    expect(response.status).toBe(429);
    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.listingFindFirst).not.toHaveBeenCalled();
  });

  it('returns 429 when the listing limiter rejects', async () => {
    const identifiers: string[] = [];
    vi.spyOn(reportListingRateLimiter, 'limit').mockImplementation(
      async (identifier: string) => {
        identifiers.push(identifier);
        if (identifier.startsWith('listing:')) {
          return {
            success: false,
            limit: 5,
            remaining: 0,
            reset: Date.now() + 3_600_000,
          };
        }
        return allowedLimit;
      },
    );
    const response = await POST(post(validBody));
    expect(response.status).toBe(429);
    expect(mocks.create).not.toHaveBeenCalled();
    expect(identifiers).toEqual(['ip:unknown', 'listing:listing-1']);
  });

  it('returns 415 when Content-Type is not application/json', async () => {
    const missing = await POST(
      new NextRequest('http://localhost/api/report-listing', {
        method: 'POST',
        body: JSON.stringify(validBody),
      }),
    );
    expect(missing.status).toBe(415);
    await expect(missing.json()).resolves.toEqual({
      error: 'Unsupported Media Type',
    });

    const wrong = await POST(post(validBody, { 'content-type': 'text/plain' }));
    expect(wrong.status).toBe(415);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('accepts application/json with a charset parameter', async () => {
    const response = await POST(
      post(validBody, { 'content-type': 'application/json; charset=utf-8' }),
    );
    expect(response.status).toBe(200);
    expect(mocks.create).toHaveBeenCalledTimes(1);
  });

  it.each(['cross-site', 'same-site'])(
    'returns 403 when Sec-Fetch-Site is %s',
    async (site) => {
      const response = await POST(post(validBody, { 'sec-fetch-site': site }));
      expect(response.status).toBe(403);
      await expect(response.json()).resolves.toEqual({ error: 'Forbidden' });
      expect(mocks.create).not.toHaveBeenCalled();
    },
  );

  it('returns 403 when Origin is not the site origin', async () => {
    const response = await POST(
      post(validBody, { origin: 'https://evil.example' }),
    );
    expect(response.status).toBe(403);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('allows same-origin and none fetch sites, and a matching Origin', async () => {
    const sameOrigin = await POST(
      post(validBody, { 'sec-fetch-site': 'same-origin' }),
    );
    expect(sameOrigin.status).toBe(200);

    const none = await POST(post(validBody, { 'sec-fetch-site': 'none' }));
    expect(none.status).toBe(200);

    const origin = await POST(
      post(validBody, { origin: 'http://localhost:3000' }),
    );
    expect(origin.status).toBe(200);
    expect(mocks.create).toHaveBeenCalledTimes(3);
  });
});
