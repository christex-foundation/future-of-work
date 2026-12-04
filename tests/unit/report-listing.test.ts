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
  create: vi.fn(),
  findFirst: vi.fn(),
  findUnique: vi.fn(),
}));

vi.mock('@/prisma', () => ({
  prisma: {
    report: {
      create: mocks.create,
      findFirst: mocks.findFirst,
    },
    bounties: {
      findUnique: mocks.findUnique,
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

const validBody = {
  listingId: 'listing-1',
  reasonTitle: 'Spam',
  userEmail: 'ada@example.com',
  reasonSubtext: 'Copied work',
};

function post(body: unknown): NextRequest {
  return new NextRequest('http://localhost/api/report-listing', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

describe('POST /api/report-listing', () => {
  beforeEach(() => {
    mocks.create.mockReset();
    mocks.findFirst.mockReset();
    mocks.findUnique.mockReset();
    mocks.create.mockResolvedValue({ id: 'report-1' });
    mocks.findFirst.mockResolvedValue(null);
    mocks.findUnique.mockResolvedValue({
      id: 'listing-1',
      title: 'A listing',
      slug: 'a-listing',
      type: 'bounty',
    });
    vi.spyOn(reportListingRateLimiter, 'limit').mockResolvedValue({
      success: true,
      limit: 5,
      remaining: 4,
      reset: Date.now() + 3_600_000,
    });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('stores one LISTING report and makes no network call', async () => {
    const response = await POST(post(validBody));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      message: 'Report notification sent successfully.',
    });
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
    expect(axios.post).not.toHaveBeenCalled();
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
  ])('returns 400 without details for invalid input %#', async (body) => {
    const response = await POST(post(body));
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: 'Invalid request',
    });
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('returns 400 when the listing id does not exist', async () => {
    mocks.findUnique.mockResolvedValue(null);
    const response = await POST(post(validBody));
    expect(response.status).toBe(400);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('returns 200 without inserting a duplicate within the window', async () => {
    mocks.findFirst.mockResolvedValue({ id: 'report-existing' });
    const response = await POST(post(validBody));
    expect(response.status).toBe(200);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('returns 429 when the IP limiter rejects', async () => {
    vi.spyOn(reportListingRateLimiter, 'limit').mockResolvedValue({
      success: false,
      limit: 5,
      remaining: 0,
      reset: Date.now() + 3_600_000,
    });
    const response = await POST(post(validBody));
    expect(response.status).toBe(429);
    expect(mocks.create).not.toHaveBeenCalled();
  });
});
