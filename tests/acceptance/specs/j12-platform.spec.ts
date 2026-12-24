// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// J12 Health check, sitemap, share images. F-64, F-77.
import type { APIRequestContext, Page } from '@playwright/test';
import { ac, journey } from '../support/ac';
import { REMOVED_URLS, SEED } from '../support/data';
import { targetBaseUrl } from '../support/env';
import { expect, test } from '../support/fixtures';
import { createSharedRun, withTargetRequest } from '../support/run-cache';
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

interface HealthzRun {
  readonly status: number;
  readonly bodyStatus: string;
  readonly version: string;
  readonly cacheControl: string;
  readonly bodyText: string;
}

interface RemovedHit {
  readonly path: string;
  readonly status: number;
  readonly location: string;
  readonly targetStatus: number | undefined;
}

interface SitemapLoc {
  readonly loc: string;
  readonly pathname: string;
  readonly isRemoved: boolean;
  readonly status: number;
}

interface SitemapRun {
  readonly status: number;
  readonly text: string;
  readonly locs: readonly SitemapLoc[];
}

interface ListingOgRun {
  readonly pageStatus: number;
  readonly ogImage: string;
  readonly resolvedPathname: string;
  readonly width: number;
  readonly height: number;
  readonly cardStatus: number;
  readonly contentType: string;
  readonly png: { readonly width: number; readonly height: number } | undefined;
}

const healthz = createSharedRun<HealthzRun>('j12-healthz');
const removedUrls = createSharedRun<readonly RemovedHit[]>('j12-removed');
const sitemap = createSharedRun<SitemapRun>('j12-sitemap');
const listingOg = createSharedRun<ListingOgRun>('j12-listing-og');

async function collectHealthz(request: APIRequestContext): Promise<HealthzRun> {
  const response = await request.get('/healthz');
  const body = (await response.json()) as {
    status: string;
    version: string;
  };
  return {
    status: response.status(),
    bodyStatus: body.status,
    version: body.version,
    cacheControl: response.headers()['cache-control'] ?? '',
    bodyText: JSON.stringify(body),
  };
}

function assertHealthz(run: HealthzRun): void {
  expect(run.status).toBe(200);
  expect(run.bodyStatus).toBe('ok');
  expect(run.version).toMatch(/^[0-9a-f]{40}$/);
  expect(run.cacheControl).toContain('no-store');
  expect(run.bodyText).not.toMatch(/DATABASE_URL|PRIVATE_KEY|SECRET|TOKEN/i);
}

async function collectRemovedUrls(
  request: APIRequestContext,
): Promise<readonly RemovedHit[]> {
  const hits: RemovedHit[] = [];
  for (const path of REMOVED_URLS) {
    const response = await request.get(path, { maxRedirects: 0 });
    const location = response.headers().location ?? '';
    let targetStatus: number | undefined;
    if (response.status() !== 404 && location !== '') {
      const target = await request.get(location, { maxRedirects: 0 });
      targetStatus = target.status();
    }
    hits.push({
      path,
      status: response.status(),
      location,
      targetStatus,
    });
  }
  return hits;
}

function assertRemovedUrls(hits: readonly RemovedHit[]): void {
  for (const hit of hits) {
    expect([301, 302, 307, 308, 404], hit.path).toContain(hit.status);
    if (hit.status !== 404) {
      expect(hit.location, hit.path).not.toBe('');
      expect(hit.targetStatus, `${hit.path} -> ${hit.location}`).toBe(200);
    }
  }
}

async function collectSitemap(request: APIRequestContext): Promise<SitemapRun> {
  const response = await request.get('/sitemap.xml');
  const text = await response.text();
  const locs = [...text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => {
    const loc = match[1] ?? '';
    const pathname = new URL(loc).pathname.replace(/\/+$/, '') || '/';
    return { loc, pathname };
  });
  const locRuns: SitemapLoc[] = [];
  for (const item of locs) {
    const page = await request.get(item.loc);
    locRuns.push({
      loc: item.loc,
      pathname: item.pathname,
      isRemoved: REMOVED_URLS.some(
        (removed) =>
          item.pathname === removed || item.pathname.startsWith(`${removed}/`),
      ),
      status: page.status(),
    });
  }
  return { status: response.status(), text, locs: locRuns };
}

function assertSitemap(run: SitemapRun): void {
  expect(run.status, 'sitemap.xml').toBe(200);
  for (const removed of [
    '/earn/grants',
    '/earn/hackathon',
    '/earn/feed',
    '/earn/regions',
    '/api/submission/like',
  ]) {
    expect(run.text).not.toContain(removed);
  }
  expect(run.locs.length, 'sitemap loc entries').toBeGreaterThan(0);
  for (const loc of run.locs) {
    expect(loc.isRemoved, loc.loc).toBe(false);
    expect(loc.status, loc.loc).toBe(200);
  }
}

async function collectListingOg(
  request: APIRequestContext,
): Promise<ListingOgRun> {
  const baseURL = targetBaseUrl();
  const page = await request.get(`/earn/listing/${SEED.openBounty.slug}`);
  const html = await page.text();
  const ogImage = metaContent(html, 'og:image') ?? '';
  const resolved = new URL(ogImage, baseURL);
  const width = Number(metaContent(html, 'og:image:width'));
  const height = Number(metaContent(html, 'og:image:height'));
  const onTarget = new URL(resolved.pathname + resolved.search, baseURL);
  const card = await request.get(onTarget.toString());
  const body = Buffer.from(await card.body());
  return {
    pageStatus: page.status(),
    ogImage,
    resolvedPathname: resolved.pathname.replace(/\/+$/, ''),
    width,
    height,
    cardStatus: card.status(),
    contentType: card.headers()['content-type'] ?? '',
    png: pngDimensions(body),
  };
}

function assertListingOg(run: ListingOgRun): void {
  expect(run.pageStatus).toBe(200);
  expect(run.ogImage, 'listing page og:image').toBeTruthy();
  expect(run.resolvedPathname).toBe('/api/dynamic-og/listing');
  expect(run.width, 'declared og:image:width').toBeGreaterThan(0);
  expect(run.height, 'declared og:image:height').toBeGreaterThan(0);
  expect(run.cardStatus).toBe(200);
  expect(run.contentType).toMatch(/^image\/png\b/);
  expect(run.png).toEqual({ width: run.width, height: run.height });
}

const FOOTER_PAGES = ['/', '/earn/all'] as const;

function isInternalFooterHref(href: string, origin: string): boolean {
  const trimmed = href.trim();
  if (
    trimmed === '' ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('tel:') ||
    trimmed.startsWith('javascript:')
  ) {
    return false;
  }
  if (trimmed.startsWith('#') || trimmed.startsWith('/')) {
    return true;
  }
  try {
    return new URL(trimmed, origin).origin === new URL(origin).origin;
  } catch {
    return false;
  }
}

/**
 * Crawl every internal `<a href>` in `<footer>` on `/` and `/earn/all`.
 * Follows redirects (talent `/earn/dashboard` → `/earn/dashboard/listings`).
 */
async function assertFooterInternalLinksOk(page: Page): Promise<void> {
  const origin = new URL(targetBaseUrl()).origin;
  const seen = new Set<string>();
  for (const path of FOOTER_PAGES) {
    const landed = await page.goto(path);
    expect(landed?.status(), path).toBeLessThan(500);
    expect(landed?.status(), path).not.toBe(404);
    const footer = page.locator('footer').first();
    await expect(footer, `${path} footer`).toBeVisible();
    const hrefs = await footer
      .locator('a[href]')
      .evaluateAll((anchors) =>
        anchors
          .map((el) => el.getAttribute('href') ?? '')
          .filter((href) => href.length > 0),
      );
    const internal = hrefs.filter((href) => isInternalFooterHref(href, origin));
    expect(internal.length, `${path} footer internal links`).toBeGreaterThan(0);
    for (const href of internal) {
      const resolved = new URL(href, `${origin}${path}`);
      const key = `${resolved.pathname}${resolved.search}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      const hit = await page.request.get(key);
      expect(hit.status(), `${path} footer ${href} -> ${key}`).toBeLessThan(
        500,
      );
      expect(hit.status(), `${path} footer ${href} -> ${key}`).not.toBe(404);
    }
  }
}

test.describe('J12 platform', { tag: ['@J12'] }, () => {
  test.describe('/healthz', () => {
    test.beforeAll(async () => {
      await healthz.load(() => withTargetRequest(collectHealthz));
    });

    const title =
      '/healthz is healthy, reports the deployed commit and is not cached';
    test(`${ac('H10')} ${title}`, { tag: ['@public'] }, () => {
      assertHealthz(healthz.require());
    });
    test(`${ac('G9')} ${title}`, { tag: ['@public'] }, () => {
      assertHealthz(healthz.require());
    });
    test(`${journey(12)} ${title}`, { tag: ['@public'] }, () => {
      assertHealthz(healthz.require());
    });
  });

  test.describe('removed URLs', () => {
    test.beforeAll(async () => {
      await removedUrls.load(() => withTargetRequest(collectRemovedUrls));
    });

    const title = 'removed URLs 404 or redirect to a kept page';
    test(`${ac('#106/J12')} ${title}`, { tag: ['@public'] }, () => {
      assertRemovedUrls(removedUrls.require());
    });
    test(`${ac('#108/J12')} ${title}`, { tag: ['@public'] }, () => {
      assertRemovedUrls(removedUrls.require());
    });
    test(`${journey(12)} ${title}`, { tag: ['@public'] }, () => {
      assertRemovedUrls(removedUrls.require());
    });
  });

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

  test.describe('sitemap', () => {
    test.beforeAll(async () => {
      await sitemap.load(() => withTargetRequest(collectSitemap));
    });

    const title = 'the sitemap lists only kept pages and every loc returns 200';
    test(`${ac('#106/J12')} ${title}`, { tag: ['@public'] }, () => {
      assertSitemap(sitemap.require());
    });
    test(`${ac('#108/J12')} ${title}`, { tag: ['@public'] }, () => {
      assertSitemap(sitemap.require());
    });
    test(`${journey(12)} ${title}`, { tag: ['@public'] }, () => {
      assertSitemap(sitemap.require());
    });
  });

  test.describe('listing og:image', () => {
    test.beforeAll(async () => {
      await listingOg.load(() => withTargetRequest(collectListingOg));
    });

    const title =
      'a published listing og:image points at the share-card and returns image/png of the declared size';
    test(`${ac('#274/J12')} ${title}`, { tag: ['@public'] }, () => {
      assertListingOg(listingOg.require());
    });
    test(`${journey(12)} ${title}`, { tag: ['@public'] }, () => {
      assertListingOg(listingOg.require());
    });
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

  test(`${ac('#407/FOOTER-404-1')} every internal footer link on / and /earn/all is a non-404 for a signed-out visitor`, {
    tag: ['@public'],
  }, async ({ page }) => {
    await assertFooterInternalLinksOk(page);
  });

  test(`${ac('#407/FOOTER-404-2')} every internal footer link on / and /earn/all is a non-404 for signed-in talent`, async ({
    talentPage,
  }) => {
    await assertFooterInternalLinksOk(talentPage);
  });
});
