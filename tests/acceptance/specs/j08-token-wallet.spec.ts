// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// J8 Token listing, wallet and payout. F-49, F-51, F-52.
// Devnet payout is not in R0. Staging carries no fee-payer (I241-3 / G7).
import { ac, journey } from '../support/ac';
import { SEED } from '../support/data';
import { expect, test } from '../support/fixtures';

const NOT_IN_R0 = 'not in R0 scope: fee-payer is post-launch (Exit Bar G7)';

test.describe('J8 token, wallet, payout', { tag: ['@J8'] }, () => {
  test(`${journey(8)} the token list carries the seeded token`, {
    tag: ['@public'],
  }, async ({ request }) => {
    const response = await request.get('/api/tokens');
    expect(response.status()).toBe(200);
    expect(JSON.stringify(await response.json())).toContain(SEED.tokenSymbol);
  });

  test(`${journey(8)} wallet routes refuse a visitor`, {
    tag: ['@public'],
  }, async ({ request }) => {
    for (const path of ['/api/wallet/assets', '/api/wallet/activity']) {
      expect((await request.get(path)).status(), path).toBe(401);
    }
  });

  test(`${journey(8)} a signed-in talent reaches the wallet routes`, async ({
    talentPage,
  }) => {
    for (const path of ['/api/wallet/assets', '/api/wallet/activity']) {
      const response = await talentPage.request.get(path);
      expect(response.status(), path).toBe(200);
      expect(await response.json(), path).toBeDefined();
    }
  });

  test(`${ac('I241-3', 'G7')} the signing route is feature_disabled`, {
    tag: ['@public'],
  }, async ({ request }) => {
    const response = await request.post(
      '/api/wallet/create-signed-transaction',
    );
    expect(response.status()).toBe(503);
    const body = (await response.json()) as {
      error: { code: string };
    };
    expect(body.error.code).toBe('feature_disabled');
  });

  test('a business pays a winner in a listed token on devnet and the transaction shows on earnings', async () => {
    test.skip(true, NOT_IN_R0);
  });
});
