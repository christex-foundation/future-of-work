// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// J8 Token listing, wallet and payout. F-49, F-51, F-52.
// Devnet payout is not in R0. Staging carries no fee-payer (I241-3 / G7).
import type { APIRequestContext } from '@playwright/test';
import { ac } from '../support/ac';
import { SEED } from '../support/data';
import { expect, test } from '../support/fixtures';
import { createSharedRun } from '../support/run-cache';

const NOT_IN_R0 = 'not in R0 scope: fee-payer is post-launch (Exit Bar G7)';
const WALLET_R1 = 'not in R0 scope: wallet is I242-12 R1';

interface SigningRun {
  readonly status: number;
  readonly code: string;
}

const signing = createSharedRun<SigningRun>('j08-signing');

async function collectSigning(request: APIRequestContext): Promise<SigningRun> {
  const response = await request.post('/api/wallet/create-signed-transaction');
  const body = (await response.json()) as {
    error: { code: string };
  };
  return { status: response.status(), code: body.error.code };
}

function assertSigningDisabled(run: SigningRun): void {
  expect(run.status).toBe(503);
  expect(run.code).toBe('feature_disabled');
}

test.describe('J8 token, wallet, payout', { tag: ['@J8'] }, () => {
  test('the token list carries the seeded token', {
    tag: ['@public'],
  }, async ({ request }) => {
    const response = await request.get('/api/tokens');
    expect(response.status()).toBe(200);
    expect(JSON.stringify(await response.json())).toContain(SEED.tokenSymbol);
  });

  test('wallet routes refuse a visitor', {
    tag: ['@public'],
  }, async ({ request }) => {
    for (const path of ['/api/wallet/assets', '/api/wallet/activity']) {
      expect((await request.get(path)).status(), path).toBe(401);
    }
  });

  test('a signed-in talent reaches the wallet routes', async () => {
    test.skip(true, WALLET_R1);
  });

  test(`${ac('I241-3')} the signing route is feature_disabled`, {
    tag: ['@public'],
  }, async ({ request }) => {
    assertSigningDisabled(
      await signing.requireAsync(() => collectSigning(request)),
    );
  });

  test(`${ac('G7')} the signing route is feature_disabled`, {
    tag: ['@public'],
  }, async ({ request }) => {
    assertSigningDisabled(
      await signing.requireAsync(() => collectSigning(request)),
    );
  });

  test('a business pays a winner in a listed token on devnet and the transaction shows on earnings', async () => {
    test.skip(true, NOT_IN_R0);
  });
});
