// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const SITE_URL = 'https://example.test';

const mocks = vi.hoisted(() => ({
  getSiteUrl: vi.fn(() => 'https://example.test'),
  findMany: vi.fn(),
}));

vi.mock('@/lib/env', () => ({
  getSiteUrl: mocks.getSiteUrl,
  isProduction: () => process.env.APP_ENV === 'production',
}));

vi.mock('@/prisma', () => ({
  prisma: {
    bounties: {
      findMany: mocks.findMany,
    },
  },
}));

import { GET as robotsGET } from '@/lib/server/robots-txt';
import { buildSitemapEntries } from '@/lib/server/sitemap';

const REMOVED_URLS = [
  '/earn/grants',
  '/earn/hackathon',
  '/earn/feed',
  '/earn/regions',
  '/api/submission/like',
] as const;

const STATIC_PATHS = [
  '/',
  '/earn/jobs/',
  '/earn/bounties/',
  '/earn/all/',
  '/earn/projects/',
  '/earn/sponsor/',
  '/earn/new/',
  '/earn/agents/',
  '/earn/agents/listings/',
] as const;

const LISTING_WHERE = {
  status: 'OPEN',
  isPublished: true,
  isActive: true,
  isPrivate: false,
} as const;

function pathnames(
  entries: Awaited<ReturnType<typeof buildSitemapEntries>>,
): string[] {
  return entries.map((entry) => new URL(entry.url).pathname);
}

function sitemapLines(body: string): string[] {
  return body.split(/\r?\n/).filter((line) => line.startsWith('Sitemap:'));
}

describe('sitemap', () => {
  beforeEach(() => {
    mocks.getSiteUrl.mockReset();
    mocks.getSiteUrl.mockReturnValue(SITE_URL);
    mocks.findMany.mockReset();
    mocks.findMany.mockResolvedValue([]);
    vi.stubEnv('APP_ENV', 'test');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const returnsStaticRoutesAndOmitsRemoved = async (): Promise<void> => {
    const entries = await buildSitemapEntries();
    const paths = pathnames(entries);

    expect(entries.length).toBeGreaterThan(0);
    expect(paths).toEqual([...STATIC_PATHS]);
    for (const removed of REMOVED_URLS) {
      expect(entries.some((entry) => entry.url.includes(removed))).toBe(false);
    }
  };

  it(
    '[AC:#106/J12] returns at least the static routes with no database rows and none of the removed URLs',
    returnsStaticRoutesAndOmitsRemoved,
  );
  it(
    '[AC:#108/J12] returns at least the static routes with no database rows and none of the removed URLs',
    returnsStaticRoutesAndOmitsRemoved,
  );

  it('builds every loc from getSiteUrl()', async () => {
    const origin = 'https://origin.example.test';
    mocks.getSiteUrl.mockReturnValue(origin);
    mocks.findMany.mockResolvedValue([
      {
        slug: 'open-bounty',
        deadline: new Date('2099-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      },
    ]);

    const entries = await buildSitemapEntries();

    expect(mocks.getSiteUrl).toHaveBeenCalled();
    expect(entries.length).toBeGreaterThan(0);
    for (const entry of entries) {
      expect(new URL(entry.url).origin).toBe(origin);
    }
  });

  it('lists prisma listings as /earn/listing/<slug> and filters unpublished/private/inactive via the query where', async () => {
    const updatedAt = new Date('2026-06-01T00:00:00.000Z');
    mocks.findMany.mockResolvedValue([
      { slug: 'kept-listing', deadline: null, updatedAt },
    ]);

    const entries = await buildSitemapEntries();
    const listingUrls = entries
      .map((entry) => entry.url)
      .filter((url) => url.includes('/earn/listing/'));

    expect(listingUrls).toEqual([`${SITE_URL}/earn/listing/kept-listing/`]);
    expect(mocks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: LISTING_WHERE,
        take: expect.any(Number),
      }),
    );
    expect(mocks.findMany.mock.calls[0]?.[0]?.where).toEqual(LISTING_WHERE);
  });

  it('uses the same output shape for APP_ENV=staging and production', async () => {
    mocks.findMany.mockResolvedValue([
      {
        slug: 'shape-listing',
        deadline: null,
        updatedAt: new Date('2026-02-02T00:00:00.000Z'),
      },
    ]);

    vi.stubEnv('APP_ENV', 'staging');
    const staging = await buildSitemapEntries();
    vi.stubEnv('APP_ENV', 'production');
    const production = await buildSitemapEntries();

    expect(staging.map((entry) => entry.url)).toEqual(
      production.map((entry) => entry.url),
    );
    expect(pathnames(staging)).toContain('/earn/listing/shape-listing/');
  });
});

describe('robots.txt', () => {
  beforeEach(() => {
    mocks.getSiteUrl.mockReset();
    mocks.getSiteUrl.mockReturnValue(SITE_URL);
    vi.stubEnv('APP_ENV', 'test');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('contains exactly one Sitemap line outside production', async () => {
    vi.stubEnv('APP_ENV', 'staging');
    const response = await robotsGET();
    const body = await response.text();

    expect(sitemapLines(body)).toEqual([`Sitemap: ${SITE_URL}/sitemap.xml`]);
    expect(body).toContain('Disallow: /');
  });

  it('contains exactly one Sitemap line in production', async () => {
    vi.stubEnv('APP_ENV', 'production');
    const response = await robotsGET();
    const body = await response.text();

    expect(sitemapLines(body)).toEqual([`Sitemap: ${SITE_URL}/sitemap.xml`]);
    expect(body).toContain('Allow: /');
  });
});
