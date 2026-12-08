// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// J8 Token listing, wallet and payout. F-49, F-51, F-52.
// Devnet payout and signing are not in R0: the fee-payer is post-launch
// (Exit Bar G7). Staging carries no fee-payer key.
import { SEED } from '../support/data';
import { expect, test } from '../support/fixtures';

const NOT_IN_R0 = 'not in R0 scope: fee-payer is post-launch (Exit Bar G7)';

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

  // The post-launch switch returns 503 before FEEPAYER_PRIVATE_KEY is read.
  // That is the checkable proof that staging has no live fee-payer.
  test('the signing route is feature_disabled @public', async ({ request }) => {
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
