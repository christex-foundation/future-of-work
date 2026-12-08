// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
});

const listingOg = vi.hoisted(() => ({
  throwNext: false,
}));

vi.mock('next/og', () => ({
  ImageResponse: function ImageResponse() {
    if (listingOg.throwNext) {
      listingOg.throwNext = false;
      throw new Error('satori failed');
    }
    return new Response(Buffer.from([137, 80, 78, 71]), {
      status: 200,
      headers: { 'content-type': 'image/png' },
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

import { GET } from '@/app/api/dynamic-og/listing/route';

function listingRequest(search: string): Request {
  const url =
    search.length === 0
      ? 'http://localhost/api/dynamic-og/listing'
      : `http://localhost/api/dynamic-og/listing?${search}`;
  return new Request(url);
}

describe('GET /api/dynamic-og/listing', () => {
  beforeEach(() => {
    listingOg.throwNext = false;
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
});
