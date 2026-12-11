// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Client error beacon. H11 is now Sentry appearance of a deliberate error
// (issue #140) and is not tagged here.
import { expect, test } from '../support/fixtures';

test.describe('client error beacon', { tag: ['@public'] }, () => {
  test('POST /api/client-error accepts a synthetic error', async ({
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

  test('GET /api/client-error is refused', async ({ request }) => {
    const response = await request.get('/api/client-error');
    expect([404, 405]).toContain(response.status());
  });
});
