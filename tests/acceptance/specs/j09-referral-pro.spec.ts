// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// J9 Referral link credit and Pro page. F-10, F-17.
import { journey } from '../support/ac';
import { expect, test } from '../support/fixtures';

test.describe('J9 referral and Pro', { tag: ['@J9'] }, () => {
  test(`${journey(9)} the Pro page renders its offer`, {
    tag: ['@public'],
  }, async ({ page }) => {
    const response = await page.goto('/earn/pro');
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading').first()).toBeVisible();
  });

  test(`${journey(9)} an unknown referral code is reported invalid`, {
    tag: ['@public'],
  }, async ({ request }) => {
    const response = await request.get('/api/user/referral/verify?code=QA0000');
    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({ valid: false });
  });

  test(`${journey(9)} the signed-in talent has a referral link`, async ({
    talentPage,
  }) => {
    const me = (await (await talentPage.request.get('/api/user')).json()) as {
      referralCode?: string;
    };
    expect(me.referralCode ?? '').not.toBe('');
  });

  test(`${journey(9)} a new user signs up through a referral link and the referrer gets one credit`, async () => {
    test.skip(
      true,
      'skipped: missing unused Privy test login (the three test logins are not new after first sign-in)',
    );
  });
});
