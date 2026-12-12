// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
});

const prismaMocks = vi.hoisted(() => ({
  findFirst: vi.fn(),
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

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);
const PUBLISHED_ID = '00000000-0000-4000-8000-000000000003';

function pngSize(body: Buffer): { width: number; height: number } | undefined {
  if (body.length < 24 || !body.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return undefined;
  }
  return {
    width: body.readUInt32BE(16),
    height: body.readUInt32BE(20),
  };
}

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

describe('GET /api/dynamic-og/listing with next/og', () => {
  beforeEach(() => {
    prismaMocks.findFirst.mockReset();
    prismaMocks.findFirst.mockResolvedValue({
      title: 'QA open bounty',
      type: 'bounty',
      token: 'USDC',
      rewardAmount: 500,
      compensationType: 'fixed',
      minRewardAsk: null,
      maxRewardAsk: null,
      sponsor: { name: 'QA Sponsor', logo: null, isVerified: true },
    });
  });

  const publishedListingOgImage = async (): Promise<void> => {
    const response = await GET(
      new Request(`http://localhost/api/dynamic-og/listing?id=${PUBLISHED_ID}`),
    );
    const body = Buffer.from(await response.arrayBuffer());
    expect(response.status).toBe(200);
    expect(pngSize(body)).toEqual({ width: 1200, height: 630 });
    expect(
      publicCacheLifetimeSeconds(response.headers.get('cache-control') ?? ''),
    ).toBeGreaterThan(0);
  };

  it(
    '[AC:J12] a published listing with a same-origin SVG token icon returns 1200x630 and a public cache lifetime',
    publishedListingOgImage,
  );
  it(
    '[AC:I274-3] a published listing with a same-origin SVG token icon returns 1200x630 and a public cache lifetime',
    publishedListingOgImage,
  );
});
