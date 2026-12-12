// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Exit Bar P1, P2, P3, P4, P5, P8, P15. Real bars. A fail on today's
// develop is expected until the budget work lands.
import type { APIRequestContext, CDPSession, Page } from '@playwright/test';
import { expect, test } from '../support/fixtures';
import { ac } from '../support/ac';
import { SEED } from '../support/data';
import { percentileNearestRank, serverTimingDurationMs } from '../support/p95';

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
const API_SAMPLE_COUNT = 20;
const API_PATHS = ['/healthz', '/api/server-time', '/api/listings'] as const;

type TimingSource = 'server-timing' | 'client';

interface ApiSample {
  readonly status: number;
  readonly ms: number;
  readonly source: TimingSource;
}

async function sampleApi(
  request: APIRequestContext,
  path: string,
): Promise<ApiSample> {
  const started = Date.now();
  const response = await request.get(path);
  const clientMs = Date.now() - started;
  const originMs = serverTimingDurationMs(
    response.headers()['server-timing'] ?? '',
  );
  return {
    status: response.status(),
    ms: originMs ?? clientMs,
    source: originMs === undefined ? 'client' : 'server-timing',
  };
}

function p95Label(path: string, p95: number, source: TimingSource): string {
  if (source === 'server-timing') {
    return `${path} origin p95 ${p95}ms (Server-Timing)`;
  }
  return `${path} p95 ${p95}ms (client RTT included; no Server-Timing header)`;
}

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
  if (/^(?:data|blob):/i.test(url)) {
    return '';
  }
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

  for (const p4 of ['#120/P4', '#135/P4'] as const) {
    test(`${ac(p4)} first-view bytes on public routes are 220 KB compressed or less`, async ({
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
        const fontsOnPath = resources.filter(isFont);
        for (const font of fontsOnPath) {
          const host = hostnameOf(font.url);
          const siteHost = hostnameOf(page.url());
          expect.soft(host, `${path} font host ${font.url}`).toBe(siteHost);
          expect
            .soft(font.url + font.mime, `${path} woff2 ${font.url}`)
            .toMatch(/woff2|font-woff2/i);
        }
        const cssText = await Promise.all(
          resources.filter(isCss).map(async (item) => {
            const response = await page.request.get(item.url);
            return response.ok() ? await response.text() : '';
          }),
        );
        const joined = cssText.join('\n');
        if (joined.includes('@font-face')) {
          expect
            .soft(joined, `${path} font-display: swap`)
            .toMatch(/font-display:\s*swap/);
          expect.soft(joined, `${path} woff2 in CSS`).toMatch(/woff2/i);
        }
      }
    });
  }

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

  test('eager JavaScript per public route is 200 KB gzipped or less', async ({
    page,
  }) => {
    for (const path of BUDGET_PATHS) {
      const resources = await captureFirstView(page, path, false);
      expect
        .soft(sumBy(resources, isJs), path)
        .toBeLessThanOrEqual(EAGER_JS_MAX);
    }
  });

  test('total JavaScript per public route is 500 KB gzipped or less', async ({
    page,
  }) => {
    for (const path of BUDGET_PATHS) {
      const resources = await captureFirstView(page, path, false);
      expect
        .soft(sumBy(resources, isJs), path)
        .toBeLessThanOrEqual(TOTAL_JS_MAX);
    }
  });

  test('Privy, Solana, gsap, motion, tiptap, PostHog and the client error beacon are not on the first load of home', async ({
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
    const jobsLink = page.locator('a[href="/earn"]').first();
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
    test.setTimeout(180_000);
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
    const healthz503: string[] = [];
    for (const path of API_PATHS) {
      const warmup = await sampleApi(request, path);
      if (path === '/healthz' && warmup.status === 503) {
        healthz503.push('warm-up');
      }
      const samples: ApiSample[] = [];
      for (let i = 0; i < API_SAMPLE_COUNT; i += 1) {
        const sample = await sampleApi(request, path);
        if (path === '/healthz' && sample.status === 503) {
          healthz503.push(`sample ${i + 1}`);
        }
        samples.push(sample);
      }
      for (const [index, sample] of samples.entries()) {
        expect
          .soft(
            sample.status,
            `${path} sample ${index + 1} HTTP ${sample.status}`,
          )
          .toBe(200);
      }
      const ok = samples.filter((sample) => sample.status === 200);
      expect.soft(ok.length, `${path} 200 samples`).toBe(API_SAMPLE_COUNT);
      if (ok.length === API_SAMPLE_COUNT) {
        const p95 = percentileNearestRank(
          ok.map((sample) => sample.ms),
          0.95,
        );
        const usedServerTiming = ok.every(
          (sample) => sample.source === 'server-timing',
        );
        const source: TimingSource = usedServerTiming
          ? 'server-timing'
          : 'client';
        const label = p95Label(path, p95, source);
        console.log(`[AC:P15] ${label}`);
        expect.soft(p95, label).toBeLessThanOrEqual(API_MAX_MS);
      }
    }
    console.log(
      `[AC:P15] cold-start 503 from /healthz: ${healthz503.length === 0 ? 'none' : healthz503.join(', ')}`,
    );
    expect(healthz503, 'cold-start 503 from /healthz').toEqual([]);
  });
});
