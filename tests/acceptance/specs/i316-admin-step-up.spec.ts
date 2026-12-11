// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// #316 / S5 admin step-up. R0 surface is GET /admin/users plus step-up
// routes. I316-3 is (manual: CTO); no acceptance test.
import { ac } from '../support/ac';
import {
  completeStepUp,
  expectAdminUsersRefused,
  isFiveXx,
  LOGOUT_PATH,
  openAdminUsers,
  stepUpPrompt,
  userRows,
  usersHeading,
} from '../support/admin-step-up';
import type { Account } from '../support/env';
import { accountFor } from '../support/env';
import { expect, test } from '../support/fixtures';

test.use({ trace: 'off', screenshot: 'off', video: 'off' });

function requireAccount(role: 'admin' | 'talent' | 'business'): Account {
  const account = accountFor(role);
  if (account === undefined) {
    throw new Error(`Privy test login for ${role} missing after fixture`);
  }
  return account;
}

test.describe('I316 admin step-up', { tag: ['@S5'] }, () => {
  test(`${ac('#316/I316-1')} a signed-in admin without step-up sees the prompt on /admin/users, not the users list`, async ({
    adminPage,
  }) => {
    const status = await openAdminUsers(adminPage);
    expect(isFiveXx(status), `/admin/users returned ${status}`).toBe(false);
    await expect(stepUpPrompt(adminPage)).toBeVisible();
    await expect(usersHeading(adminPage)).toHaveCount(0);
    await expect(userRows(adminPage)).toHaveCount(0);
  });

  test(`${ac('#316/I316-2')} after step-up, /admin/users shows the users list and no prompt`, async ({
    adminPage,
  }) => {
    const account = requireAccount('admin');
    await completeStepUp(adminPage.request, account);
    const status = await openAdminUsers(adminPage);
    expect(isFiveXx(status), `/admin/users returned ${status}`).toBe(false);
    await expect(usersHeading(adminPage)).toBeVisible();
    await expect(stepUpPrompt(adminPage)).toHaveCount(0);
  });

  test('logout clears the step-up cookie so /admin/users shows the prompt again', async ({
    adminPage,
  }) => {
    const account = requireAccount('admin');
    await completeStepUp(adminPage.request, account);
    await openAdminUsers(adminPage);
    await expect(usersHeading(adminPage)).toBeVisible();
    const logout = await adminPage.request.post(LOGOUT_PATH, {
      maxRedirects: 0,
    });
    expect(isFiveXx(logout.status()), `logout ${logout.status()}`).toBe(false);
    const status = await openAdminUsers(adminPage);
    expect(isFiveXx(status), `/admin/users returned ${status}`).toBe(false);
    await expect(stepUpPrompt(adminPage)).toBeVisible();
    await expect(usersHeading(adminPage)).toHaveCount(0);
  });

  test(`${ac('#316/I316-4')} a learner and a business user cannot open /admin/users after they attempt step-up`, async ({
    talentPage,
    businessPage,
  }) => {
    const talent = requireAccount('talent');
    const business = requireAccount('business');
    await completeStepUp(talentPage.request, talent);
    await completeStepUp(businessPage.request, business);
    await expectAdminUsersRefused(talentPage);
    await expectAdminUsersRefused(businessPage);
  });
});
