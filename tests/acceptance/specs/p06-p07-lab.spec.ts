// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Exit Bar P6 (Lighthouse Slow 4G lab) and P7 (J26 400 kbps / 300 ms).
// Failures on today's develop are expected until the budget work lands.
import type { CDPSession, Page } from '@playwright/test';
import { expect, test } from '../support/fixtures';
import { ac } from '../support/ac';
import { SEED } from '../support/data';

const J26_KBPS = 50_000;
const J26_LATENCY_MS = 300;
const SLOW_4G_KBPS = 209_715;
const SLOW_4G_LATENCY_MS = 150;
const LCP_MAX_MS = 2_500;
const CLS_MAX = 0.1;
const TBT_MAX_MS = 300;
const TTFB_MAX_MS = 800;
const CONTENT_MAX_MS = 5_000;
const TAP_MAX_MS = 8_000;

const LAB_PATHS = [
  '/',
  '/earn/all',
  `/earn/listing/${SEED.openBounty.slug}`,
] as const;

interface LabMetrics {
  readonly lcp: number;
  readonly cls: number;
  readonly tbt: number;
  readonly ttfb: number;
}

async function throttle(
  page: Page,
  options: {
    readonly downloadThroughput: number;
    readonly latency: number;
    readonly cpuRate: number;
  },
): Promise<CDPSession> {
  const session: CDPSession = await page.context().newCDPSession(page);
  await session.send('Network.enable');
  await session.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: options.latency,
    downloadThroughput: options.downloadThroughput,
    uploadThroughput: options.downloadThroughput,
  });
  await session.send('Emulation.setCPUThrottlingRate', {
    rate: options.cpuRate,
  });
  return session;
}

async function attachLabObservers(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const metrics = { lcp: 0, cls: 0, tbt: 0 };
    (
      globalThis as typeof globalThis & {
        __labMetrics: { lcp: number; cls: number; tbt: number };
      }
    ).__labMetrics = metrics;
    try {
      new PerformanceObserver((list) => {
        const entries = list.getEntries();
        const last = entries[entries.length - 1];
        if (last) {
          metrics.lcp = last.startTime;
        }
      }).observe({ type: 'largest-contentful-paint', buffered: true });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const shift = entry as {
            hadRecentInput?: boolean;
            value?: number;
          };
          if (!shift.hadRecentInput) {
            metrics.cls += shift.value ?? 0;
          }
        }
      }).observe({ type: 'layout-shift', buffered: true });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          metrics.tbt += Math.max(0, entry.duration - 50);
        }
      }).observe({ type: 'longtask', buffered: true });
    } catch {
      // Chromium without the observer types still records navigation TTFB.
    }
  });
}

async function labMetrics(page: Page): Promise<LabMetrics> {
  return page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0] as
      | PerformanceNavigationTiming
      | undefined;
    const ttfb =
      nav === undefined
        ? Number.POSITIVE_INFINITY
        : nav.responseStart - nav.requestStart;
    const observed = (
      globalThis as typeof globalThis & {
        __labMetrics?: { lcp: number; cls: number; tbt: number };
      }
    ).__labMetrics;
    return {
      lcp: observed?.lcp ?? Number.POSITIVE_INFINITY,
      cls: observed?.cls ?? Number.POSITIVE_INFINITY,
      tbt: observed?.tbt ?? Number.POSITIVE_INFINITY,
      ttfb,
    };
  });
}

test.describe('lab timing budgets', { tag: ['@public'] }, () => {
  test.describe.configure({ timeout: 180_000 });

  test(`${ac('P6')} Lighthouse Slow 4G lab: LCP 2.5 s, CLS 0.1, TBT 300 ms, TTFB 800 ms`, async ({
    page,
  }) => {
    for (const path of LAB_PATHS) {
      const session = await throttle(page, {
        downloadThroughput: SLOW_4G_KBPS,
        latency: SLOW_4G_LATENCY_MS,
        cpuRate: 4,
      });
      await attachLabObservers(page);
      await page.goto(path, { waitUntil: 'load' });
      await page.waitForTimeout(1_000);
      const metrics = await labMetrics(page);
      await session.detach();
      expect.soft(metrics.lcp, `${path} LCP`).toBeLessThanOrEqual(LCP_MAX_MS);
      expect.soft(metrics.cls, `${path} CLS`).toBeLessThanOrEqual(CLS_MAX);
      expect.soft(metrics.tbt, `${path} TBT`).toBeLessThanOrEqual(TBT_MAX_MS);
      expect
        .soft(metrics.ttfb, `${path} server response`)
        .toBeLessThanOrEqual(TTFB_MAX_MS);
    }
  });

  test(`${ac('P7')} J26 profile: home, jobs list and job detail show main content in 5 s and first tap in 8 s`, async ({
    page,
  }) => {
    const session = await throttle(page, {
      downloadThroughput: J26_KBPS,
      latency: J26_LATENCY_MS,
      cpuRate: 1,
    });
    for (const path of LAB_PATHS) {
      const started = Date.now();
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('h1, main, [role="main"]').first()).toBeVisible(
        { timeout: CONTENT_MAX_MS },
      );
      expect(Date.now() - started, `${path} main content`).toBeLessThanOrEqual(
        CONTENT_MAX_MS,
      );
    }
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const jobsLink = page.locator('a[href="/earn/all"]').first();
    await expect(jobsLink).toBeVisible({ timeout: CONTENT_MAX_MS });
    const tapStarted = Date.now();
    await jobsLink.click();
    await expect(page.locator('h1, main, [role="main"]').first()).toBeVisible({
      timeout: TAP_MAX_MS,
    });
    expect(Date.now() - tapStarted, 'first tap').toBeLessThanOrEqual(
      TAP_MAX_MS,
    );
    await session.detach();
  });
});
