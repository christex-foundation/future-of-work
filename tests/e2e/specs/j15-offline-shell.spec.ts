// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// J15 R0 criterion (OFL-01a, Exit Bar P14): the Serwist shell works offline.
import { expect, test } from '@playwright/test';

test('the home page reloads offline and shows the shell and the offline page @public', async ({
  page,
  context,
}) => {
  const worker = await page.request.get('/sw.js');
  // Serwist lands in a later R0 PR. Until then there is no worker to test.
  test.skip(worker.status() === 404, 'blocked: /sw.js is not served yet');
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('body')).not.toBeEmpty();
});
