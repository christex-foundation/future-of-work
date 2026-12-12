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
  getTokenIcon: async () => '/assets/dollar.svg',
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
const INJECTED_TITLE = 'Injected listing title';
const INJECTED_NAME = 'Injected person';
const LEAK_TEXT =
  /prisma|postgres|sqlstate|p202\d|database_url|econnrefused|stack trace|\bat Object\.|\bat async |password|secret|invocation/i;

function listingRequest(search: string): Request {
  const url =
    search.length === 0
      ? 'http://localhost/api/dynamic-og/listing'
      : `http://localhost/api/dynamic-og/listing?${search}`;
  return new Request(url);
}

/**
 * Public lifetime in seconds from Cache-Control (`public` plus max-age or
 * s-maxage). Undefined when the header is missing, is not public, or has
 * no positive lifetime. Matches tests/acceptance/support/share-card.ts.
 */
function publicCacheLifetimeSeconds(cacheControl: string): number | undefined {
  const parts = cacheControl
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .filter((part) => part.length > 0);
  if (!parts.includes('public')) {
    return undefined;
  }
  for (const part of parts) {
    const match = /^(?:s-maxage|max-age)=(\d+)$/.exec(part);
    const value = match?.[1];
    if (value === undefined) {
      continue;
    }
    const seconds = Number(value);
    if (seconds > 0) {
      return seconds;
    }
  }
  return undefined;
}

function shareCardLeaks(
  body: Buffer,
  unpublishedTitle: string,
): readonly string[] {
  const text = body.toString('utf8');
  const hits: string[] = [];
  if (unpublishedTitle.length > 0 && text.includes(unpublishedTitle)) {
    hits.push('unpublished listing title');
  }
  if (LEAK_TEXT.test(text)) {
    hits.push('stack, database, or secret text');
  }
  return hits;
}

function imgSrcs(node: unknown): string[] {
  if (node === null || node === undefined || typeof node !== 'object') {
    return [];
  }
  if (Array.isArray(node)) {
    return node.flatMap(imgSrcs);
  }
  const element = node as {
    type?: unknown;
    props?: { src?: unknown; children?: unknown };
  };
  const fromChildren = imgSrcs(element.props?.children);
  if (element.type === 'img' && typeof element.props?.src === 'string') {
    return [element.props.src, ...fromChildren];
  }
  return fromChildren;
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

  it('[AC:I274-2] unknown listing id returns 404, never 5xx', async () => {
    const response = await GET(listingRequest(`id=${UNKNOWN_ID}`));
    const body = Buffer.from(await response.arrayBuffer());
    expect(shareCardLeaks(body, DRAFT_TITLE)).toEqual([]);
    expect(body.toString('utf8')).not.toContain(DRAFT_POC_EMAIL);
    expect(response.status).toBeLessThan(500);
    expect([200, 404]).toContain(response.status);
    expect(response.status).toBe(404);
    expect(listingOg.imageCalls).toBe(0);
  });

  it('[AC:I274-2] unpublished listing id returns the same 404 as missing and leaks no listing data', async () => {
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
    const missingBytes = Buffer.from(await missing.arrayBuffer());
    const unpublishedBytes = Buffer.from(await unpublished.arrayBuffer());
    expect(shareCardLeaks(unpublishedBytes, DRAFT_TITLE)).toEqual([]);
    expect(unpublishedBytes.toString('utf8')).not.toContain(DRAFT_POC_EMAIL);
    expect(unpublished.status).toBeLessThan(500);
    expect([200, 404]).toContain(unpublished.status);
    expect(unpublished.status).toBe(404);
    expect(missing.status).toBe(unpublished.status);
    expect(listingOg.imageCalls).toBe(0);
    expect(unpublishedBytes.equals(missingBytes)).toBe(true);
    expect(unpublishedBytes.toString('utf8')).not.toContain('Hidden Co');
    expect(reactText(listingOg.lastElement)).not.toContain(DRAFT_TITLE);
  });

  it('[AC:I274-2] malformed listing id returns the same 404 as missing, never 5xx', async () => {
    const missing = await GET(listingRequest(`id=${UNKNOWN_ID}`));
    prismaMocks.findFirst.mockClear();
    const malformed = await GET(listingRequest('id=not-a-uuid'));
    const missingBytes = Buffer.from(await missing.arrayBuffer());
    const malformedBytes = Buffer.from(await malformed.arrayBuffer());
    expect(shareCardLeaks(malformedBytes, DRAFT_TITLE)).toEqual([]);
    expect(malformed.status).toBeLessThan(500);
    expect([200, 404]).toContain(malformed.status);
    expect(malformed.status).toBe(404);
    expect(prismaMocks.findFirst).not.toHaveBeenCalled();
    expect(malformedBytes.equals(missingBytes)).toBe(true);
  });

  it('[AC:#274/I274-3] published listing share cards set Cache-Control and omit personal fields', async () => {
    const response = await GET(listingRequest(`id=${PUBLISHED_ID}`));
    expect(response.status).toBe(200);
    const cache = response.headers.get('cache-control') ?? '';
    const lifetime = publicCacheLifetimeSeconds(cache);
    expect(lifetime, 'Cache-Control public lifetime').toBeGreaterThan(0);
    expect(cache).toMatch(/public/i);
    expect(cache).toMatch(/max-age=/i);
    expect(imgSrcs(listingOg.lastElement).join('\n')).not.toMatch(
      /dollar\.svg|localhost|127\.0\.0\.1/i,
    );
    expect(reactText(listingOg.lastElement)).toContain('QA open bounty');
    expect(reactText(listingOg.lastElement)).not.toContain(DRAFT_POC_EMAIL);
    expect(JSON.stringify([...response.headers.entries()])).not.toContain(
      DRAFT_POC_EMAIL,
    );
  });

  it('[AC:I274-3] missing listing responses stay no-store', async () => {
    const response = await GET(listingRequest(`id=${UNKNOWN_ID}`));
    const cache = response.headers.get('cache-control');
    expect(cache).toBeTruthy();
    expect(cache).toMatch(/no-store/i);
    expect(cache).not.toMatch(/public/i);
    expect(publicCacheLifetimeSeconds(cache ?? '')).toBeUndefined();
  });

  it('[AC:I274-4] extra query parameters do not change the share-card bytes', async () => {
    const base = await GET(listingRequest(`id=${PUBLISHED_ID}`));
    const extra = await GET(
      listingRequest(
        new URLSearchParams({
          id: PUBLISHED_ID,
          title: INJECTED_TITLE,
          name: INJECTED_NAME,
        }).toString(),
      ),
    );
    expect(base.status).toBe(200);
    expect(extra.status).toBe(200);
    const baseBody = Buffer.from(await base.arrayBuffer());
    const extraBody = Buffer.from(await extra.arrayBuffer());
    expect(extraBody.equals(baseBody)).toBe(true);
    expect(shareCardLeaks(extraBody, INJECTED_TITLE)).toEqual([]);
    expect(shareCardLeaks(extraBody, INJECTED_NAME)).toEqual([]);
    expect(reactText(listingOg.lastElement)).toContain('QA open bounty');
    expect(reactText(listingOg.lastElement)).not.toContain(INJECTED_TITLE);
    expect(reactText(listingOg.lastElement)).not.toContain(INJECTED_NAME);
  });
});
