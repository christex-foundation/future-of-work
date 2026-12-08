// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Exit Bar H11 / P2: the browser reports errors through POST /api/client-error
// without a Sentry SDK on first load.
import { expect, test } from '@playwright/test';
import { ac } from '../support/ac';

test.describe('H11 client error beacon', { tag: ['@public'] }, () => {
  test(`${ac('H11')} POST /api/client-error accepts a synthetic error`, async ({
    request,
  }) => {
    const response = await request.post('/api/client-error', {
      headers: { 'content-type': 'application/json' },
      data: {
        kind: 'error',
        name: 'Error',
        message: 'synthetic acceptance beacon',
      },
    });
    expect(response.status()).toBe(204);
  });

  test(`${ac('H11')} GET /api/client-error is refused`, async ({ request }) => {
    const response = await request.get('/api/client-error');
    expect([404, 405]).toContain(response.status());
  });
});
