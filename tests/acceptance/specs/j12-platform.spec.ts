// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// J12 Health check, sitemap, share images. F-64, F-77.
import type { APIRequestContext } from '@playwright/test';
import { ac, journey } from '../support/ac';
import { REMOVED_URLS, SEED } from '../support/data';
import { expect, test } from '../support/fixtures';
import {
  listingOgPath,
  metaContent,
  pngDimensions,
  publicCacheLifetimeSeconds,
  shareCardLeaks,
} from '../support/share-card';

interface SeedListing {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
}

async function assertListingShareCard(
  request: APIRequestContext,
  listing: SeedListing,
): Promise<void> {
  const page = await request.get(`/earn/listing/${listing.slug}`);
  expect(page.status(), `${listing.slug} listing page (seed PR #349)`).toBe(
    200,
  );
  const html = await page.text();
  const ogImage = metaContent(html, 'og:image');
  expect(ogImage, `${listing.slug} og:image`).toBeTruthy();
  expect(ogImage ?? '', listing.slug).toContain(listing.id);
  const width = Number(metaContent(html, 'og:image:width')) || 1200;
  const height = Number(metaContent(html, 'og:image:height')) || 630;
  // Same-origin OG path (I274-3/4). Listing og:image is an absolute
  // git-develop preview URL; that host is protection-gated and returns HTML.
  const card = await request.get(listingOgPath(listing.id));
  expect(card.status(), listing.slug).toBe(200);
  expect(card.headers()['content-type'] ?? '', listing.slug).toMatch(
    /^image\/png\b/,
  );
  const body = Buffer.from(await card.body());
  expect(pngDimensions(body), listing.slug).toEqual({ width, height });
}

test.describe('J12 platform', { tag: ['@J12'] }, () => {
  test(`${ac('H10', 'G9')}${journey(12)} /healthz is healthy, reports the deployed commit and is not cached`, {
    tag: ['@public'],
  }, async ({ request }) => {
    const response = await request.get('/healthz');
    expect(response.status()).toBe(200);
    const body = (await response.json()) as {
      status: string;
      version: string;
    };
    expect(body.status).toBe('ok');
    expect(body.version).toMatch(/^[0-9a-f]{40}$/);
    expect(response.headers()['cache-control']).toContain('no-store');
    expect(JSON.stringify(body)).not.toMatch(
      /DATABASE_URL|PRIVATE_KEY|SECRET|TOKEN/i,
    );
  });

  for (const j12 of ['#106/J12', '#108/J12'] as const) {
    test(`${ac(j12)}${journey(12)} removed URLs 404 or redirect to a kept page`, {
      tag: ['@public'],
    }, async ({ request }) => {
      for (const path of REMOVED_URLS) {
        const response = await request.get(path, { maxRedirects: 0 });
        expect([301, 302, 307, 308, 404], path).toContain(response.status());
        if (response.status() !== 404) {
          const location = response.headers().location ?? '';
          expect(location, path).not.toBe('');
          const target = await request.get(location, { maxRedirects: 0 });
          expect(target.status(), `${path} -> ${location}`).toBe(200);
        }
      }
    });
  }

  test(`${journey(12)} share images render for the home page, a listing, a talent and a skill`, {
    tag: ['@public'],
  }, async ({ request, baseURL }) => {
    const home = await request.get('/');
    expect(home.status()).toBe(200);
    const homeImage = metaContent(await home.text(), 'og:image');
    expect(homeImage, 'home og:image').toBeTruthy();
    const homeCard = await request.get(new URL(homeImage ?? '', baseURL).href);
    expect(homeCard.status(), 'home share image').toBe(200);
    expect(homeCard.headers()['content-type'] ?? '').toMatch(/^image\//);

    const urls = [
      `/api/dynamic-og/listing?title=${encodeURIComponent(SEED.openBounty.title)}&type=bounty`,
      `/api/dynamic-og/talent?name=QA%20Talent&username=${SEED.talentUsernames[0]}`,
      '/api/dynamic-og/skill?skill=Frontend',
    ];
    for (const url of urls) {
      const response = await request.get(url);
      expect(response.status(), url).toBe(200);
      expect(response.headers()['content-type'], url).toMatch(/^image\//);
    }
  });

  test(`${journey(12)} security headers are present on a page, an API route and a static asset`, {
    tag: ['@public'],
  }, async ({ request }) => {
    const page = await request.get('/');
    const api = await request.get('/api/server-time');
    const html = await page.text();
    const assetPath = /\/_next\/static\/[^"'\\\s]+\.(?:js|css)/.exec(html)?.[0];
    expect(assetPath, 'the home page links a static asset').toBeDefined();
    const asset = await request.get(assetPath ?? '/');
    for (const [label, response] of [
      ['page', page],
      ['api', api],
      ['asset', asset],
    ] as const) {
      expect(
        response.headers()['strict-transport-security'] ?? '',
        `${label} HSTS`,
      ).toMatch(/max-age=/);
      expect(
        response.headers()['x-content-type-options'] ?? '',
        `${label} nosniff`,
      ).toBe('nosniff');
    }
  });

  for (const j12 of ['#106/J12', '#108/J12'] as const) {
    test(`${ac(j12)}${journey(12)} the sitemap lists only kept pages and every loc returns 200`, {
      tag: ['@public'],
    }, async ({ request }) => {
      const response = await request.get('/sitemap.xml');
      expect(response.status(), 'sitemap.xml').toBe(200);
      const text = await response.text();
      for (const removed of [
        '/earn/grants',
        '/earn/hackathon',
        '/earn/feed',
        '/earn/regions',
        '/api/submission/like',
      ]) {
        expect(text).not.toContain(removed);
      }
      const locs = [...text.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
        (match) => match[1] ?? '',
      );
      expect(locs.length, 'sitemap loc entries').toBeGreaterThan(0);
      for (const loc of locs) {
        const pathname = new URL(loc).pathname.replace(/\/+$/, '') || '/';
        expect(
          REMOVED_URLS.some(
            (removed) =>
              pathname === removed || pathname.startsWith(`${removed}/`),
          ),
          loc,
        ).toBe(false);
        const page = await request.get(loc);
        expect(page.status(), loc).toBe(200);
      }
    });
  }

  test(`${ac('#274/J12')}${journey(12)} a published listing og:image points at the share-card and returns image/png of the declared size`, {
    tag: ['@public'],
  }, async ({ request, baseURL }) => {
    const page = await request.get(`/earn/listing/${SEED.openBounty.slug}`);
    expect(page.status()).toBe(200);
    const html = await page.text();
    const ogImage = metaContent(html, 'og:image');
    expect(ogImage, 'listing page og:image').toBeTruthy();
    const resolved = new URL(ogImage ?? '', baseURL);
    expect(resolved.pathname.replace(/\/+$/, '')).toBe(
      '/api/dynamic-og/listing',
    );
    const width = Number(metaContent(html, 'og:image:width'));
    const height = Number(metaContent(html, 'og:image:height'));
    expect(width, 'declared og:image:width').toBeGreaterThan(0);
    expect(height, 'declared og:image:height').toBeGreaterThan(0);

    const onTarget = new URL(resolved.pathname + resolved.search, baseURL);
    const card = await request.get(onTarget.toString());
    expect(card.status()).toBe(200);
    expect(card.headers()['content-type'] ?? '').toMatch(/^image\/png\b/);
    const body = Buffer.from(await card.body());
    expect(pngDimensions(body)).toEqual({ width, height });
  });

  test(`${ac('I274-2')} a missing, unpublished or malformed listing id never 5xx and leaks no unpublished fields`, {
    tag: ['@public'],
  }, async ({ request }) => {
    const cases: ReadonlyArray<{
      readonly label: string;
      readonly path: string;
    }> = [
      {
        label: 'unknown id',
        path: listingOgPath('00000000-0000-4000-a000-00000000dead'),
      },
      {
        label: 'unpublished id',
        path: listingOgPath(SEED.draftBounty.id),
      },
      { label: 'malformed id', path: listingOgPath('not-a-uuid') },
    ];
    for (const item of cases) {
      const response = await request.get(item.path);
      const body = Buffer.from(await response.body());
      const text = body.toString('utf8');
      expect(shareCardLeaks(body, SEED.draftBounty.title), item.label).toEqual(
        [],
      );
      expect(text, item.label).not.toContain('qa-poc@example.com');
      expect(response.status(), item.label).toBeLessThan(500);
      expect([200, 404], item.label).toContain(response.status());
      if (response.status() === 200) {
        expect(response.headers()['content-type'] ?? '', item.label).toMatch(
          /^image\//,
        );
      }
    }
  });

  test(`${ac('I274-3')} the share-card Cache-Control has a public lifetime above zero`, {
    tag: ['@public'],
  }, async ({ request }) => {
    const response = await request.get(listingOgPath(SEED.openBounty.id));
    expect(response.status()).toBe(200);
    const lifetime = publicCacheLifetimeSeconds(
      response.headers()['cache-control'] ?? '',
    );
    expect(lifetime, 'Cache-Control public lifetime').toBeGreaterThan(0);
  });

  test(`${ac('I274-4')} extra query parameters do not change the share-card bytes`, {
    tag: ['@public'],
  }, async ({ request }) => {
    const id = SEED.openBounty.id;
    const base = await request.get(listingOgPath(id));
    const extra = await request.get(
      `${listingOgPath(id)}&title=${encodeURIComponent('Injected listing title')}&name=${encodeURIComponent('Injected person')}`,
    );
    expect(base.status()).toBe(200);
    expect(extra.status()).toBe(200);
    const baseBody = Buffer.from(await base.body());
    const extraBody = Buffer.from(await extra.body());
    expect(extraBody.equals(baseBody)).toBe(true);
    expect(shareCardLeaks(extraBody, 'Injected listing title')).toEqual([]);
    expect(shareCardLeaks(extraBody, 'Injected person')).toEqual([]);
  });

  test(`${ac('I274-5')} a 300-character listing title still returns a valid share-card image of the declared size`, {
    tag: ['@public'],
  }, async ({ request }) => {
    await assertListingShareCard(request, SEED.shareCardLongTitle);
  });

  test(`${ac('I274-5')} a non-Latin listing title still returns a valid share-card image of the declared size`, {
    tag: ['@public'],
  }, async ({ request }) => {
    await assertListingShareCard(request, SEED.shareCardNonLatin);
  });
});
