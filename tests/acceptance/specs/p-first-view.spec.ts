// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Exit Bar P1, P2, P3, P4, P5, P8, P15. Real bars. A fail on today's
// develop is expected until the budget work lands.
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  APIRequestContext,
  Browser,
  CDPSession,
  Page,
} from '@playwright/test';
import { expect, test } from '../support/fixtures';
import { ac } from '../support/ac';
import { SEED } from '../support/data';
import { targetBaseUrl } from '../support/env';
import { percentileNearestRank, serverTimingDurationMs } from '../support/p95';
import { attachProtectionBypassRoute } from '../support/protection-bypass';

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

const FORBIDDEN_FIRST_LOAD =
  /privy\.io|solana|gsap|framer\.com|tiptap|posthog\.com|walletconnect|client-error-beacon/i;

const CACHE_MAX_AGE_MS = 15 * 60 * 1000;

type BudgetPath = (typeof BUDGET_PATHS)[number];

interface PathCapture {
  readonly path: BudgetPath;
  readonly resources: readonly Resource[];
  readonly pageUrl: string;
  readonly cssText: string;
}

interface RouteRun {
  readonly capture: PathCapture;
  readonly site: string;
  readonly homeNavJs: number | undefined;
  readonly homeNavError: Error | undefined;
  readonly captureMs: number;
}

type RouteState =
  | { readonly status: 'missing' }
  | { readonly status: 'error'; readonly error: Error }
  | { readonly status: 'ok'; readonly value: RouteRun };

type PersistedRoute =
  | {
      readonly status: 'ok';
      readonly capture: PathCapture;
      readonly site: string;
      readonly homeNavJs: number | null;
      readonly homeNavError: string | null;
      readonly captureMs: number;
    }
  | { readonly status: 'error'; readonly message: string };

const routeState = new Map<BudgetPath, RouteState>();

const asError = (error: unknown): Error =>
  error instanceof Error ? error : new Error(String(error));

const routeCacheSlug = (route: BudgetPath): string => encodeURIComponent(route);

/**
 * Playwright starts a new worker after a failed test, which drops
 * in-memory beforeAll state. Key by parent pid and route so one
 * invocation recaptures neither a sibling AC nor a different path.
 * Files older than 15 minutes are ignored: a reused pid on a long-lived
 * machine must not serve a stale capture.
 */
const captureCachePath = (route: BudgetPath): string =>
  path.join(
    os.tmpdir(),
    `fow-p-first-view-${process.ppid}-${routeCacheSlug(route)}.json`,
  );

const readCaptureCache = (route: BudgetPath): PersistedRoute | undefined => {
  const file = captureCachePath(route);
  if (!existsSync(file)) {
    return undefined;
  }
  const ageMs = Date.now() - statSync(file).mtimeMs;
  if (ageMs > CACHE_MAX_AGE_MS) {
    return undefined;
  }
  const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
  if (typeof parsed !== 'object' || parsed === null || !('status' in parsed)) {
    return undefined;
  }
  return parsed as PersistedRoute;
};

const writeCaptureCache = (
  route: BudgetPath,
  payload: PersistedRoute,
): void => {
  writeFileSync(captureCachePath(route), JSON.stringify(payload));
};

const applyRouteRun = (route: BudgetPath, run: RouteRun): void => {
  routeState.set(route, { status: 'ok', value: run });
};

const extraOrigins = (
  resources: readonly Resource[],
  site: string,
): readonly string[] => {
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
  return [...extra];
};

const jsBytes = (resources: readonly Resource[]): number =>
  sumBy(resources, isJs);

/**
 * Returns this route's 400 kbps first-view capture. Throws so a capture
 * miss is a failure, not a skip (Playwright skips tests when beforeAll
 * throws; Tick omits `<skipped/>` and would leave the box untouched).
 */
const requireRoute = (route: BudgetPath): RouteRun => {
  const state = routeState.get(route) ?? { status: 'missing' };
  if (state.status === 'ok') {
    return state.value;
  }
  if (state.status === 'error') {
    throw state.error;
  }
  throw new Error(`400 kbps first-view capture did not run for ${route}`);
};

const requireHomeNavJs = (): number => {
  const run = requireRoute('/');
  if (run.homeNavError !== undefined) {
    throw run.homeNavError;
  }
  if (run.homeNavJs === undefined) {
    throw new Error('jobs-board navigation JS was not measured');
  }
  return run.homeNavJs;
};

const readCssText = async (
  page: Page,
  resources: readonly Resource[],
): Promise<string> => {
  const cssText = await Promise.all(
    resources.filter(isCss).map(async (item) => {
      const response = await page.request.get(item.url);
      return response.ok() ? await response.text() : '';
    }),
  );
  return cssText.join('\n');
};

function assertFirstViewBytes(capture: PathCapture): void {
  const { path, resources, pageUrl, cssText } = capture;
  const html = sumBy(resources, isHtml);
  const css = sumBy(resources, isCss);
  const fonts = sumBy(resources, isFont);
  const images = sumBy(resources, isImage);
  const js = jsBytes(resources);
  const total = html + css + fonts + images + js;
  expect.soft(html, `${path} HTML`).toBeLessThanOrEqual(HTML_MAX);
  expect.soft(css, `${path} CSS`).toBeLessThanOrEqual(CSS_MAX);
  expect.soft(fonts, `${path} fonts`).toBeLessThanOrEqual(FONT_MAX);
  expect.soft(total, `${path} first view`).toBeLessThanOrEqual(FIRST_VIEW_MAX);
  const siteHost = hostnameOf(pageUrl);
  for (const font of resources.filter(isFont)) {
    const host = hostnameOf(font.url);
    expect.soft(host, `${path} font host ${font.url}`).toBe(siteHost);
    expect
      .soft(font.url + font.mime, `${path} woff2 ${font.url}`)
      .toMatch(/woff2|font-woff2/i);
  }
  if (cssText.includes('@font-face')) {
    expect
      .soft(cssText, `${path} font-display: swap`)
      .toMatch(/font-display:\s*swap/);
    expect.soft(cssText, `${path} woff2 in CSS`).toMatch(/woff2/i);
  }
}

async function captureRoute(
  browser: Browser,
  route: BudgetPath,
): Promise<RouteRun> {
  const started = Date.now();
  const baseURL = targetBaseUrl();
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 1280, height: 720 },
  });
  await attachProtectionBypassRoute(context, baseURL);
  const page = await context.newPage();
  try {
    const resources = await captureFirstView(page, route, true);
    const cssText = await readCssText(page, resources);
    const capture: PathCapture = {
      path: route,
      resources,
      pageUrl: page.url(),
      cssText,
    };
    let navJs: number | undefined;
    let navError: Error | undefined;
    if (route === '/') {
      try {
        navJs = await captureClientNavJs(page);
      } catch (error) {
        navError = asError(error);
      }
    }
    const captureMs = Date.now() - started;
    console.log(`[p-first-view] ${route} capture ${captureMs}ms`);
    return {
      capture,
      site: originOf(baseURL),
      homeNavJs: navJs,
      homeNavError: navError,
      captureMs,
    };
  } finally {
    await context.close();
  }
}

async function loadOrCaptureRoute(
  browser: Browser,
  route: BudgetPath,
): Promise<void> {
  const cached = readCaptureCache(route);
  if (cached !== undefined) {
    if (cached.status === 'error') {
      routeState.set(route, {
        status: 'error',
        error: new Error(cached.message),
      });
      return;
    }
    applyRouteRun(route, {
      capture: cached.capture,
      site: cached.site,
      homeNavJs: cached.homeNavJs === null ? undefined : cached.homeNavJs,
      homeNavError:
        cached.homeNavError === null
          ? undefined
          : new Error(cached.homeNavError),
      captureMs: cached.captureMs,
    });
    console.log(
      `[p-first-view] ${route} capture ${cached.captureMs}ms (cache)`,
    );
    return;
  }
  try {
    const run = await captureRoute(browser, route);
    applyRouteRun(route, run);
    writeCaptureCache(route, {
      status: 'ok',
      capture: run.capture,
      site: run.site,
      homeNavJs: run.homeNavJs ?? null,
      homeNavError: run.homeNavError?.message ?? null,
      captureMs: run.captureMs,
    });
  } catch (error) {
    const next = asError(error);
    routeState.set(route, { status: 'error', error: next });
    writeCaptureCache(route, { status: 'error', message: next.message });
  }
}

async function captureClientNavJs(page: Page): Promise<number> {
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
  return sumBy(js, () => true);
}

test.describe('performance budgets', { tag: ['@public'] }, () => {
  test.describe.configure({ timeout: 60_000 });

  for (const route of BUDGET_PATHS) {
    test.describe(route, () => {
      test.beforeAll(async ({ browser }) => {
        try {
          await loadOrCaptureRoute(browser, route);
        } catch (error) {
          routeState.set(route, { status: 'error', error: asError(error) });
        }
      });

      test(`${ac('#120/P4')} ${route} first-view bytes stay inside the HTML, CSS, font and 220 KiB budgets`, () => {
        assertFirstViewBytes(requireRoute(route).capture);
      });

      test(`${ac('#135/P4')} ${route} first-view bytes stay inside the HTML, CSS, font and 220 KiB budgets`, () => {
        assertFirstViewBytes(requireRoute(route).capture);
      });

      test(`${ac('P5')} ${route} first-view request origins are the site and Cloudinary`, () => {
        const { capture, site } = requireRoute(route);
        expect
          .soft([...extraOrigins(capture.resources, site)], route)
          .toEqual([]);
      });

      test(`${route} eager JS stays at or under 200 KiB`, () => {
        expect
          .soft(
            jsBytes(requireRoute(route).capture.resources),
            `${route} eager JS`,
          )
          .toBeLessThanOrEqual(EAGER_JS_MAX);
      });

      test(`${route} total JS stays at or under 500 KiB`, () => {
        expect
          .soft(
            jsBytes(requireRoute(route).capture.resources),
            `${route} total JS`,
          )
          .toBeLessThanOrEqual(TOTAL_JS_MAX);
      });

      if (route === '/') {
        test('home first view loads no forbidden bundles', () => {
          const hits = requireRoute('/')
            .capture.resources.filter(
              (item) => isJs(item) && FORBIDDEN_FIRST_LOAD.test(item.url),
            )
            .map((item) => item.url);
          expect.soft(hits).toEqual([]);
        });

        test(`${ac('P8')} jobs-board client navigation adds at most 20 KiB of JS`, () => {
          expect
            .soft(requireHomeNavJs())
            .toBeLessThanOrEqual(SECOND_NAV_JS_MAX);
        });
      }
    });
  }

  test(`${ac('P15')} page TTFB is 800 ms or less and API time is 500 ms or less`, async ({
    page,
    request,
  }) => {
    test.setTimeout(60_000);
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
    const pathResults = await Promise.all(
      API_PATHS.map(async (path) => {
        const warmup = await sampleApi(request, path);
        const samples: ApiSample[] = [];
        const sample503: string[] = [];
        if (path === '/healthz' && warmup.status === 503) {
          sample503.push('warm-up');
        }
        for (let i = 0; i < API_SAMPLE_COUNT; i += 1) {
          const sample = await sampleApi(request, path);
          if (path === '/healthz' && sample.status === 503) {
            sample503.push(`sample ${i + 1}`);
          }
          samples.push(sample);
        }
        return { path, samples, sample503 };
      }),
    );
    for (const { path, samples, sample503 } of pathResults) {
      healthz503.push(...sample503);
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
