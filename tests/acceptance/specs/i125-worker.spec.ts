// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// I125-1..3: worker cache scope, worker/CSP headers, no personal data
// cached on the device.
import type { Page } from '@playwright/test';
import { ac } from '../support/ac';
import { SEED } from '../support/data';
import { accountFor, missingVars } from '../support/env';
import { expect, test } from '../support/fixtures';

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const PHONE_RE = /(?:\+|tel:)\d{8,15}\b/;
const TOKEN_RE =
  /\b(?:sk_live_|rk_live_|whsec_|Bearer\s+[A-Za-z0-9._-]{12,}|eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9._-]{8,})/;

const JOBS_AND_DASHBOARD = [
  '/earn/all',
  `/earn/listing/${SEED.openBounty.slug}`,
  '/earn/dashboard',
] as const;

const FORBIDDEN_CACHE =
  /\/earn\/(?:dashboard|new|listings?)\b|\/api\/sponsor-dashboard\b|\/api\/god\b/i;

async function cachedUrls(page: Page): Promise<readonly string[]> {
  return page.evaluate(async () => {
    const urls: string[] = [];
    const names = await caches.keys();
    for (const name of names) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        urls.push(request.url);
      }
    }
    return urls;
  });
}

async function deviceStoreText(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const chunks: string[] = [];
    const names = await caches.keys();
    for (const name of names) {
      chunks.push(name);
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        chunks.push(request.url);
        const response = await cache.match(request);
        if (response !== undefined) {
          chunks.push(await response.clone().text());
        }
      }
    }
    const indexed = (
      globalThis as unknown as {
        indexedDB?: {
          databases?: () => Promise<ReadonlyArray<{ name?: string }>>;
        };
      }
    ).indexedDB;
    if (indexed?.databases !== undefined) {
      const dbs = await indexed.databases();
      chunks.push(JSON.stringify(dbs));
    }
    return chunks.join('\n');
  });
}

test.describe('I125 worker scope and device cache', {
  tag: ['@public'],
}, () => {
  test(`${ac('#125/I125-2')} the worker is no-cache and CSP allows worker-src and manifest-src self`, async ({
    request,
  }) => {
    const worker = await request.get('/sw.js');
    expect(worker.status()).toBe(200);
    expect(worker.headers()['cache-control'] ?? '').toMatch(/\bno-cache\b/i);

    const page = await request.get('/');
    expect(page.status()).toBe(200);
    const csp = page.headers()['content-security-policy-report-only'] ?? '';
    expect(csp, 'worker-src').toMatch(/worker-src[^;]*'self'/);
    expect(csp, 'manifest-src').toMatch(/manifest-src[^;]*'self'/);
  });

  test(`${ac('#125/I125-1')} jobs and dashboard go to the network and show the offline page when offline`, async ({
    page,
    context,
  }) => {
    const worker = await page.request.get('/sw.js');
    expect(worker.status()).toBe(200);
    await page.goto('/');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    for (const path of JOBS_AND_DASHBOARD) {
      await page.goto(path);
    }
    await context.setOffline(true);
    for (const path of JOBS_AND_DASHBOARD) {
      await page.goto(path);
      await expect(
        page.getByRole('heading', { name: /you need a connection/i }),
        path,
      ).toBeVisible();
    }
    const urls = await cachedUrls(page);
    expect(
      urls.filter((url) => FORBIDDEN_CACHE.test(url)),
      'cache holds no jobs, business or admin entries',
    ).toEqual([]);
  });

  test(`${ac('#125/I125-3')} after a signed-in session the device cache holds no email, phone or sign-in token`, async ({
    talentPage,
  }) => {
    const account = accountFor('talent');
    if (account === undefined) {
      test.skip(true, `blocked: set ${missingVars('talent').join(' and ')}`);
      return;
    }
    await talentPage.goto('/earn/all');
    await talentPage.goto(`/earn/listing/${SEED.openBounty.slug}`);
    await talentPage.goto('/earn/dashboard');
    const stored = await deviceStoreText(talentPage);
    expect(stored, 'cached email').not.toMatch(EMAIL_RE);
    expect(stored, 'cached phone').not.toMatch(PHONE_RE);
    expect(stored, 'cached token').not.toMatch(TOKEN_RE);
  });
});
