// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Exit Bar P1, P2, P3, P4, P5, P8, P15. Real bars. A fail on today's
// develop is expected until the budget work lands.
import type { CDPSession, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { ac } from '../support/ac';
import { SEED } from '../support/data';

const KBPS_400 = 50_000;
const LATENCY_MS = 300;
const FIRST_VIEW_MAX = 220 * 1024;
const HTML_MAX = 40 * 1024;
const CSS_MAX = 30 * 1024;
const FONT_MAX = 90 * 1024;
const EAGER_JS_MAX = 200 * 1024;
const TOTAL_JS_MAX = 500 * 1024;
const SECOND_NAV_JS_MAX = 20 * 1024;
const TTFB_MAX_MS = 800;
const API_MAX_MS = 500;

const BUDGET_PATHS = [
  '/',
  '/earn/all',
  `/earn/listing/${SEED.openBounty.slug}`,
  '/earn/signin',
] as const;

interface Resource {
  readonly type: string;
  readonly url: string;
  readonly encoded: number;
  readonly mime: string;
}

interface NetworkEvent {
  readonly type?: string;
  readonly requestId?: string;
  readonly encodedDataLength?: number;
  readonly response?: { readonly url?: string; readonly mimeType?: string };
}

const originOf = (url: string): string => {
  try {
    return new URL(url).origin;
  } catch {
    return '';
  }
};

const hostnameOf = (url: string): string => {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return '';
  }
};

async function captureFirstView(
  page: Page,
  path: string,
  throttle: boolean,
): Promise<readonly Resource[]> {
  const session: CDPSession = await page.context().newCDPSession(page);
  await session.send('Network.enable');
  if (throttle) {
    await session.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: LATENCY_MS,
      downloadThroughput: KBPS_400,
      uploadThroughput: KBPS_400,
    });
  }
  const pending = new Map<
    string,
    { type: string; url: string; mime: string }
  >();
  const finished: Resource[] = [];
  session.on('Network.responseReceived', (event: NetworkEvent) => {
    const id = event.requestId;
    if (id === undefined) {
      return;
    }
    pending.set(id, {
      type: event.type ?? '',
      url: event.response?.url ?? '',
      mime: event.response?.mimeType ?? '',
    });
  });
  session.on('Network.loadingFinished', (event: NetworkEvent) => {
    const id = event.requestId;
    if (id === undefined) {
      return;
    }
    const meta = pending.get(id);
    if (meta === undefined) {
      return;
    }
    finished.push({
      ...meta,
      encoded: event.encodedDataLength ?? 0,
    });
  });
  await page.goto(path, { waitUntil: 'load' });
  await page.waitForTimeout(750);
  await session.detach();
  return finished;
}

const sumBy = (
  resources: readonly Resource[],
  match: (item: Resource) => boolean,
): number =>
  resources.reduce(
    (total, item) => (match(item) ? total + item.encoded : total),
    0,
  );

const isJs = (item: Resource): boolean =>
  item.type === 'Script' || item.mime.includes('javascript');
const isCss = (item: Resource): boolean =>
  item.type === 'Stylesheet' || item.mime.includes('css');
const isFont = (item: Resource): boolean =>
  item.type === 'Font' || item.mime.includes('font');
const isImage = (item: Resource): boolean =>
  item.type === 'Image' || item.mime.startsWith('image/');
const isHtml = (item: Resource): boolean =>
  item.type === 'Document' || item.mime.includes('html');

test.describe('performance budgets', { tag: ['@public'] }, () => {
  test.describe.configure({ timeout: 120_000 });

  test(`${ac('P4')} first-view bytes on public routes are 220 KB compressed or less`, async ({
    page,
  }) => {
    for (const path of BUDGET_PATHS) {
      const resources = await captureFirstView(page, path, true);
      const html = sumBy(resources, isHtml);
      const css = sumBy(resources, isCss);
      const fonts = sumBy(resources, isFont);
      const images = sumBy(resources, isImage);
      const js = sumBy(resources, isJs);
      const total = html + css + fonts + images + js;
      expect.soft(html, `${path} HTML`).toBeLessThanOrEqual(HTML_MAX);
      expect.soft(css, `${path} CSS`).toBeLessThanOrEqual(CSS_MAX);
      expect.soft(fonts, `${path} fonts`).toBeLessThanOrEqual(FONT_MAX);
      expect
        .soft(total, `${path} first view`)
        .toBeLessThanOrEqual(FIRST_VIEW_MAX);
    }
  });

  test(`${ac('P5')} first view uses at most our origin and Cloudinary`, async ({
    page,
    baseURL,
  }) => {
    const site = originOf(baseURL ?? '');
    for (const path of BUDGET_PATHS) {
      const resources = await captureFirstView(page, path, false);
      const extra = new Set<string>();
      for (const item of resources) {
        const origin = originOf(item.url);
        if (origin === '' || origin === site) {
          continue;
        }
        const host = hostnameOf(item.url);
        if (host === 'res.cloudinary.com' || host.endsWith('.cloudinary.com')) {
          continue;
        }
        extra.add(origin);
      }
      expect.soft([...extra], path).toEqual([]);
    }
  });

  test(`${ac('P1')} eager JavaScript per public route is 200 KB gzipped or less`, async ({
    page,
  }) => {
    for (const path of BUDGET_PATHS) {
      const resources = await captureFirstView(page, path, false);
      expect
        .soft(sumBy(resources, isJs), path)
        .toBeLessThanOrEqual(EAGER_JS_MAX);
    }
  });

  test(`${ac('P3')} total JavaScript per public route is 500 KB gzipped or less`, async ({
    page,
  }) => {
    for (const path of BUDGET_PATHS) {
      const resources = await captureFirstView(page, path, false);
      expect
        .soft(sumBy(resources, isJs), path)
        .toBeLessThanOrEqual(TOTAL_JS_MAX);
    }
  });

  test(`${ac('P2', 'I259-4')} Privy, Solana, gsap, motion, tiptap, PostHog and the client error beacon are not on the first load of home`, async ({
    page,
  }) => {
    const resources = await captureFirstView(page, '/', false);
    const forbidden =
      /privy\.io|solana|gsap|framer\.com|tiptap|posthog\.com|walletconnect|client-error-beacon/i;
    const hits = resources
      .filter((item) => isJs(item) && forbidden.test(item.url))
      .map((item) => item.url);
    expect(hits).toEqual([]);
  });

  test(`${ac('P8')} a client-side navigation to the jobs board costs 20 KB gzipped or less`, async ({
    page,
  }) => {
    await captureFirstView(page, '/', false);
    const session: CDPSession = await page.context().newCDPSession(page);
    await session.send('Network.enable');
    const pending = new Map<
      string,
      { type: string; url: string; mime: string }
    >();
    const extra: Resource[] = [];
    session.on('Network.responseReceived', (event: NetworkEvent) => {
      const id = event.requestId;
      if (id === undefined) {
        return;
      }
      pending.set(id, {
        type: event.type ?? '',
        url: event.response?.url ?? '',
        mime: event.response?.mimeType ?? '',
      });
    });
    session.on('Network.loadingFinished', (event: NetworkEvent) => {
      const id = event.requestId;
      if (id === undefined) {
        return;
      }
      const meta = pending.get(id);
      if (meta === undefined) {
        return;
      }
      extra.push({ ...meta, encoded: event.encodedDataLength ?? 0 });
    });
    const jobsLink = page.locator('a[href="/earn/all"]').first();
    await expect(jobsLink).toBeVisible();
    await jobsLink.click();
    await page.waitForLoadState('load');
    await page.waitForTimeout(750);
    await session.detach();
    const js = extra.filter(
      (item) => isJs(item) && !item.mime.startsWith('image/'),
    );
    expect(sumBy(js, () => true)).toBeLessThanOrEqual(SECOND_NAV_JS_MAX);
  });

  test(`${ac('P15')} page TTFB is 800 ms or less and API time is 500 ms or less`, async ({
    page,
    request,
  }) => {
    for (const path of BUDGET_PATHS) {
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      const ttfb = await page.evaluate(() => {
        const nav = performance.getEntriesByType('navigation')[0] as
          | PerformanceNavigationTiming
          | undefined;
        if (nav === undefined) {
          return Number.POSITIVE_INFINITY;
        }
        return nav.responseStart - nav.requestStart;
      });
      expect.soft(ttfb, path).toBeLessThanOrEqual(TTFB_MAX_MS);
    }
    const apiTimes: number[] = [];
    for (const path of ['/healthz', '/api/server-time', '/api/listings']) {
      const started = Date.now();
      await request.get(path);
      apiTimes.push(Date.now() - started);
    }
    apiTimes.sort((a, b) => a - b);
    const p95Index = Math.max(0, Math.ceil(apiTimes.length * 0.95) - 1);
    expect(apiTimes[p95Index] ?? Number.POSITIVE_INFINITY).toBeLessThanOrEqual(
      API_MAX_MS,
    );
  });
});
