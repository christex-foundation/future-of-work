// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// J1 Sign in by emailed code and complete the talent profile.
// F-01, F-03, F-13.
import { accountFor, authIsRequired } from '../support/env';
import { expect, test } from '../support/fixtures';
import { submitWrongCode } from '../support/session';

test.describe('J1 sign in and profile', () => {
  test('the sign-in dialog offers the email-code route @public', async ({
    page,
  }) => {
    await page.goto('/earn/all');
    await page
      .getByRole('button', { name: /sign ?up|log ?in/i })
      .first()
      .click();
    await expect(
      page.getByRole('button', { name: 'Continue with Email' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Continue with Email' }).click();
    await expect(
      page.getByPlaceholder('Enter your email address'),
    ).toBeVisible();
  });

  test('a wrong code is refused with a plain message', async ({ page }) => {
    const account = accountFor('talent');
    if (account === undefined) {
      if (authIsRequired()) {
        throw new Error('Privy test login for talent is not configured');
      }
      test.skip(
        true,
        'blocked: set PRIVY_TEST_TALENT_EMAIL and PRIVY_TEST_OTP',
      );
      return;
    }
    await submitWrongCode(page, account);
  });

  test('a correct code signs the talent in and the session reads back', async ({
    talentPage,
  }) => {
    const account = accountFor('talent');
    await talentPage.goto('/earn/welcome');
    await expect(
      talentPage.getByRole('button', { name: 'Continue with Email' }),
    ).toHaveCount(0);
    const response = await talentPage.request.get('/api/user');
    expect(response.status()).toBe(200);
    const body = (await response.json()) as { email?: string };
    expect(body.email?.toLowerCase()).toBe(account?.email);
  });

  test('the signed-in talent sees the Edit Profile control on their own page', async ({
    talentPage,
  }) => {
    const me = (await (await talentPage.request.get('/api/user')).json()) as {
      username?: string;
    };
    expect(me.username).toBeTruthy();
    await talentPage.goto(`/earn/t/${me.username}`);
    await expect(
      talentPage.getByRole('button', { name: 'Edit Profile' }),
    ).toBeVisible();
  });

  // A new account is needed to walk the empty-profile form (J1 criterion 2),
  // and a Privy test login stops being new after its first sign-in.
  test.fixme('a new user completes the talent profile and sees no hub or district question', async () => {});
});
