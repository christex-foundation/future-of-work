// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Exit Bar H9 / R-07: every request carries a request ID in the response.
import { expect, test } from '../support/fixtures';
import { ac } from '../support/ac';

test.describe('H9 request id', { tag: ['@public'] }, () => {
  test(`${ac('H9')} a supplied x-request-id is echoed on the response`, async ({
    request,
  }) => {
    const id = 'qa-reqid-acceptance-01';
    const response = await request.get('/healthz', {
      headers: { 'x-request-id': id },
    });
    expect(response.status()).toBe(200);
    expect(response.headers()['x-request-id']).toBe(id);
  });

  test(`${ac('H9')} a response without a supplied id still carries x-request-id`, async ({
    request,
  }) => {
    const response = await request.get('/healthz');
    const echoed = response.headers()['x-request-id'] ?? '';
    expect(echoed.length).toBeGreaterThanOrEqual(8);
  });
});
