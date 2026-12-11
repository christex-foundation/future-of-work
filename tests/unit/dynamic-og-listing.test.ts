// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
});

const listingOg = vi.hoisted(() => ({
  throwNext: false,
  lastElement: undefined as unknown,
  lastHeaders: undefined as HeadersInit | undefined,
  imageCalls: 0,
}));

const prismaMocks = vi.hoisted(() => ({
  findFirst: vi.fn(),
}));

vi.mock('next/og', () => ({
  ImageResponse: function ImageResponse(
    element: unknown,
    options?: { headers?: HeadersInit },
  ) {
    listingOg.imageCalls += 1;
    listingOg.lastElement = element;
    listingOg.lastHeaders = options?.headers;
    if (listingOg.throwNext) {
      listingOg.throwNext = false;
      throw new Error('satori failed');
    }
    const headers = new Headers({ 'content-type': 'image/png' });
    if (options?.headers) {
      new Headers(options.headers).forEach((value, key) => {
        headers.set(key, value);
      });
    }
    return new Response(Buffer.from([137, 80, 78, 71]), {
      status: 200,
      headers,
    });
  },
}));

vi.mock('@/lib/server/log', () => ({
  default: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('@/server/tokenList', () => ({
  getTokenIcon: async () => null,
}));

vi.mock('@/prisma', () => ({
  prisma: {
    bounties: {
      findFirst: prismaMocks.findFirst,
    },
  },
}));

import { GET } from '@/app/api/dynamic-og/listing/route';

const UNKNOWN_ID = '00000000-0000-4000-8000-000000000001';
const UNPUBLISHED_ID = '00000000-0000-4000-8000-000000000002';
const PUBLISHED_ID = '00000000-0000-4000-8000-000000000003';
const DRAFT_TITLE = 'Unpublished listing title';
const DRAFT_POC_EMAIL = 'poc@example.com';

function listingRequest(search: string): Request {
  const url =
    search.length === 0
      ? 'http://localhost/api/dynamic-og/listing'
      : `http://localhost/api/dynamic-og/listing?${search}`;
  return new Request(url);
}

function reactText(node: unknown): string {
  if (node === null || node === undefined || typeof node === 'boolean') {
    return '';
  }
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(reactText).join('');
  }
  if (typeof node === 'object' && 'props' in node) {
    return reactText(
      (node as { props?: { children?: unknown } }).props?.children,
    );
  }
  return '';
}

describe('GET /api/dynamic-og/listing', () => {
  beforeEach(() => {
    listingOg.throwNext = false;
    listingOg.lastElement = undefined;
    listingOg.lastHeaders = undefined;
    listingOg.imageCalls = 0;
    prismaMocks.findFirst.mockReset();
    prismaMocks.findFirst.mockImplementation(
      async ({ where }: { where: { id: string; isPublished?: boolean } }) => {
        if (where.id === PUBLISHED_ID && where.isPublished === true) {
          return {
            title: 'QA open bounty',
            type: 'bounty',
            token: 'USDC',
            rewardAmount: 500,
            compensationType: 'fixed',
            minRewardAsk: null,
            maxRewardAsk: null,
            sponsor: { name: 'QA Sponsor', logo: null, isVerified: false },
          };
        }
        if (where.id === UNPUBLISHED_ID && where.isPublished !== true) {
          return {
            title: DRAFT_TITLE,
            type: 'bounty',
            token: 'USDC',
            rewardAmount: 99999,
            compensationType: 'fixed',
            minRewardAsk: null,
            maxRewardAsk: null,
            sponsor: { name: 'Hidden Co', logo: null, isVerified: false },
            poc: { email: DRAFT_POC_EMAIL },
          };
        }
        return null;
      },
    );
  });

  it('[AC:J12] listing page og:image points at the share-card endpoint by id', () => {
    const src = readFileSync(
      path.join(
        path.dirname(fileURLToPath(import.meta.url)),
        '../../src/layouts/Listing.tsx',
      ),
      'utf8',
    );
    expect(src).toContain('api/dynamic-og/listing');
    expect(src).toContain("searchParams.set('id'");
    expect(src).not.toContain("searchParams.set('title'");
  });

  it('[AC:J12] returns an image for title and type', async () => {
    const response = await GET(
      listingRequest('title=QA%20open%20bounty&type=bounty'),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toMatch(/^image\//);
  });

  it('[AC:J12] does not return 500 when the query is missing', async () => {
    const response = await GET(listingRequest(''));
    expect(response.status).not.toBe(500);
    const ok =
      response.status === 200 ||
      (response.status >= 400 && response.status < 500);
    expect(ok).toBe(true);
  });

  it('[AC:J12] does not return 500 when the title contains a percent sign', async () => {
    const response = await GET(
      listingRequest(`title=${encodeURIComponent('100% remote')}&type=bounty`),
    );
    expect(response.status).not.toBe(500);
  });

  it('[AC:J12] returns a fallback image when generation throws', async () => {
    listingOg.throwNext = true;
    const response = await GET(
      listingRequest('title=QA%20open%20bounty&type=bounty'),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toMatch(/^image\//);
  });

  it('[AC:I274-2] unknown listing id returns the generic fallback, never 5xx', async () => {
    const response = await GET(listingRequest(`id=${UNKNOWN_ID}`));
    expect(response.status).toBe(200);
    expect(response.status).toBeLessThan(500);
    expect(response.headers.get('content-type')).toMatch(/^image\//);
    expect(listingOg.imageCalls).toBe(0);
  });

  it('[AC:I274-2] unpublished listing id returns the same generic fallback and leaks no listing data', async () => {
    const missing = await GET(listingRequest(`id=${UNKNOWN_ID}`));
    const unpublished = await GET(
      listingRequest(
        new URLSearchParams({
          id: UNPUBLISHED_ID,
          title: DRAFT_TITLE,
          sponsor: 'Hidden Co',
          reward: '99999',
        }).toString(),
      ),
    );
    expect(unpublished.status).toBe(200);
    expect(unpublished.status).toBeLessThan(500);
    expect(listingOg.imageCalls).toBe(0);
    const missingBytes = Buffer.from(await missing.arrayBuffer());
    const unpublishedBytes = Buffer.from(await unpublished.arrayBuffer());
    expect(unpublishedBytes.equals(missingBytes)).toBe(true);
    expect(unpublishedBytes.toString('utf8')).not.toContain(DRAFT_TITLE);
    expect(unpublishedBytes.toString('utf8')).not.toContain('Hidden Co');
    expect(reactText(listingOg.lastElement)).not.toContain(DRAFT_TITLE);
  });

  it('[AC:I274-2] malformed listing id returns the generic fallback, never 5xx', async () => {
    const missing = await GET(listingRequest(`id=${UNKNOWN_ID}`));
    prismaMocks.findFirst.mockClear();
    const malformed = await GET(listingRequest('id=not-a-uuid'));
    expect(malformed.status).toBe(200);
    expect(malformed.status).toBeLessThan(500);
    expect(prismaMocks.findFirst).not.toHaveBeenCalled();
    const missingBytes = Buffer.from(await missing.arrayBuffer());
    const malformedBytes = Buffer.from(await malformed.arrayBuffer());
    expect(malformedBytes.equals(missingBytes)).toBe(true);
  });

  it('[AC:I274-3] published listing share cards set Cache-Control and omit personal fields', async () => {
    const response = await GET(listingRequest(`id=${PUBLISHED_ID}`));
    expect(response.status).toBe(200);
    const cache = response.headers.get('cache-control');
    expect(cache).toBeTruthy();
    expect(cache).toMatch(/public/i);
    expect(reactText(listingOg.lastElement)).toContain('QA open bounty');
    expect(reactText(listingOg.lastElement)).not.toContain(DRAFT_POC_EMAIL);
  });

  it('[AC:I274-3] fallback responses stay no-store', async () => {
    const response = await GET(listingRequest(`id=${UNKNOWN_ID}`));
    const cache = response.headers.get('cache-control');
    expect(cache).toBeTruthy();
    expect(cache).toMatch(/no-store/i);
    expect(cache).not.toMatch(/public/i);
  });
});
