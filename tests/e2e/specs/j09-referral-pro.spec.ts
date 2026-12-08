// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// J9 Referral link credit and Pro page. F-10, F-17.
import { expect, test } from '../support/fixtures';

test.describe('J9 referral and Pro', () => {
  test('the Pro page renders its offer @public', async ({ page }) => {
    const response = await page.goto('/earn/pro');
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading').first()).toBeVisible();
  });

  test('an unknown referral code is reported invalid @public', async ({
    request,
  }) => {
    const response = await request.get('/api/user/referral/verify?code=QA0000');
    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({ valid: false });
  });

  test('the signed-in talent has a referral link', async ({ talentPage }) => {
    const me = (await (await talentPage.request.get('/api/user')).json()) as {
      referralCode?: string;
    };
    expect(me.referralCode ?? '').not.toBe('');
  });

  // A new Privy user has to sign up through /earn/r/<code> and finish a
  // profile. The three test logins are not new after their first sign-in.
  test.fixme('a new user signs up through a referral link and the referrer gets one credit', async () => {});
});
