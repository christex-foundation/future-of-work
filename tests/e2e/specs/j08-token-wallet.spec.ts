// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// J8 Token listing, wallet and devnet payout. F-49, F-51, F-52.
import { SEED } from '../support/data';
import { expect, test } from '../support/fixtures';

test.describe('J8 token, wallet, payout', () => {
  test('the token list carries the seeded token @public', async ({
    request,
  }) => {
    const response = await request.get('/api/tokens');
    expect(response.status()).toBe(200);
    expect(JSON.stringify(await response.json())).toContain(SEED.tokenSymbol);
  });

  test('wallet routes refuse a visitor @public', async ({ request }) => {
    for (const path of ['/api/wallet/assets', '/api/wallet/activity']) {
      expect((await request.get(path)).status(), path).toBe(401);
    }
  });

  test('a signed-in talent reaches the wallet routes', async ({
    talentPage,
  }) => {
    for (const path of ['/api/wallet/assets', '/api/wallet/activity']) {
      const status = (await talentPage.request.get(path)).status();
      // The chain RPC can be slow or unset on staging. Auth and routing are
      // what this check proves.
      expect([200, 502, 503], path).toContain(status);
    }
  });

  // Staging holds no fee-payer key (Exit Bar G7), and the signing route
  // answers 503 feature_disabled. A devnet payout cannot be proved here.
  test.fixme('a business pays a winner in a listed token on devnet and the transaction shows on earnings', async () => {});
});
