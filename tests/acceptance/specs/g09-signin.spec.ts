// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Exit Bar G9 (R-27) Privy sign-in. Home, listing, and image stay in g09-smoke.
import { ac } from '../support/ac';
import { SEED } from '../support/data';
import { expect, test } from '../support/fixtures';

test.describe('G9 sign-in smoke', () => {
  test(`${ac('G9')} the test talent signs in and sees Edit Profile on their own page`, async ({
    talentPage,
  }) => {
    const username = SEED.talentUsernames[0];
    await talentPage.goto(`/earn/t/${username}`);
    await expect(talentPage).toHaveURL(new RegExp(`/earn/t/${username}`));
    await expect(
      talentPage.getByRole('button', { name: 'Edit Profile' }),
    ).toBeVisible();
    await expect(talentPage.getByRole('button', { name: 'Login' })).toHaveCount(
      0,
    );
  });

  test(`${ac('G9')} the test business signs in and reaches the listings dashboard`, async ({
    businessPage,
  }) => {
    await businessPage.goto('/earn/dashboard/listings');
    await expect(businessPage).toHaveURL(/\/earn\/dashboard\/listings/);
    await expect(
      businessPage.getByRole('button', { name: 'Create new listing' }),
    ).toBeVisible();
    await expect(businessPage.getByText(SEED.openBounty.title)).toBeVisible();
  });
});
