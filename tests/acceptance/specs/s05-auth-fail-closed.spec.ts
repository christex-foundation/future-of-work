// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Exit Bar S5: missing, forged or expired Privy token gives 401. A learner
// token on an admin route gives 403.
import { ac } from '../support/ac';
import { expect, test } from '../support/fixtures';

test.describe('S5 auth fail closed', { tag: ['@S5'] }, () => {
  test(`${ac('S5')} missing session on an authenticated route is 401`, {
    tag: ['@public'],
  }, async ({ request }) => {
    for (const path of ['/api/user', '/api/wallet/assets', '/api/user/stats']) {
      expect((await request.get(path)).status(), path).toBe(401);
    }
  });

  test(`${ac('S5')} a forged bearer token is 401`, {
    tag: ['@public'],
  }, async ({ request }) => {
    const response = await request.get('/api/user', {
      headers: { Authorization: 'Bearer qa-forged-token' },
    });
    expect(response.status()).toBe(401);
  });

  test(`${ac('S5')} a talent token on a GOD route is 403`, async ({
    talentPage,
  }) => {
    const response = await talentPage.request.get(
      '/api/user/resolve-privy-dids',
    );
    expect(response.status()).toBe(403);
  });
});
