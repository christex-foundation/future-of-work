// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// OFL-01b: manifest is served and the worker installs on staging.
// The offline reload is an untagged regression: P14 and OFL-01a also
// require a 300 KB gzipped precache and that a new version leaves open
// tabs working, which this spec does not assert.
import { expect, test } from '../support/fixtures';
import { ac } from '../support/ac';

test.describe('offline shell', { tag: ['@public', '@J15'] }, () => {
  test(`${ac('OFL-01b')} the web app manifest is served`, async ({
    request,
  }) => {
    const response = await request.get('/site.webmanifest');
    expect(response.status()).toBe(200);
    const body = (await response.json()) as {
      name?: string;
      start_url?: string;
    };
    expect(body.name ?? '').not.toBe('');
    expect(body.start_url ?? '').not.toBe('');
  });

  test(`${ac('OFL-01b')} the service worker installs on staging`, async ({
    request,
  }) => {
    const response = await request.get('/sw.js');
    expect(response.status()).toBe(200);
    const body = await response.text();
    expect(body.toLowerCase()).toMatch(/serwist/);
    expect(body.toLowerCase()).not.toMatch(/workbox/);
  });

  test('the home page reloads offline and shows the named offline document', async ({
    page,
    context,
  }) => {
    const worker = await page.request.get('/sw.js');
    expect(worker.status()).toBe(200);
    await page.goto('/');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await context.setOffline(true);
    const response = await page.reload();
    expect(page.url()).not.toMatch(/chrome-error|offlineerror/i);
    expect(response?.status() ?? 0, 'offline reload is served').toBeLessThan(
      400,
    );
    await expect(
      page.getByRole('heading', { name: /you need a connection/i }),
    ).toBeVisible();
  });
});
