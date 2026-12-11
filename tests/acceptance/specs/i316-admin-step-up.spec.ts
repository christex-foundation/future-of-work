// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// #316 / S5 admin step-up. R0 surface is GET /admin/users plus step-up
// routes. I316-3 is (manual: CTO); no acceptance test.
import { ac } from '../support/ac';
import {
  collectUserRecordHits,
  completeStepUp,
  expectAdminUsersRefused,
  expectStepUpRoutesForbidden,
  formatCanaryHits,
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
import { signInWithEmailCode } from '../support/session';

test.use({ trace: 'off', screenshot: 'off', video: 'off' });

function requireAccount(role: 'admin' | 'talent' | 'business'): Account {
  const account = accountFor(role);
  if (account === undefined) {
    throw new Error(`Privy test login for ${role} missing after fixture`);
  }
  return account;
}

test.describe('I316 admin step-up', { tag: ['@S5'] }, () => {
  test(`${ac('#316/I316-1')} a signed-in admin without step-up sees the prompt on /admin/users, and no user records load`, async ({
    adminPage,
  }) => {
    const hits = await collectUserRecordHits(adminPage, async () => {
      const status = await openAdminUsers(adminPage);
      expect(isFiveXx(status), `/admin/users returned ${status}`).toBe(false);
      await expect(stepUpPrompt(adminPage)).toBeVisible();
      await expect(usersHeading(adminPage)).toHaveCount(0);
      await expect(userRows(adminPage)).toHaveCount(0);
    });
    expect(hits, formatCanaryHits(hits)).toEqual([]);
  });

  test(`${ac('#316/I316-2')} after step-up, /admin/users shows the users list, no prompt, and seed usernames`, async ({
    adminPage,
  }) => {
    const account = requireAccount('admin');
    await completeStepUp(adminPage.request, account);
    const hits = await collectUserRecordHits(adminPage, async () => {
      const status = await openAdminUsers(adminPage);
      expect(isFiveXx(status), `/admin/users returned ${status}`).toBe(false);
      await expect(usersHeading(adminPage)).toBeVisible();
      await expect(stepUpPrompt(adminPage)).toHaveCount(0);
    });
    expect(
      hits.length,
      'scan found no seed usernames after step-up',
    ).toBeGreaterThan(0);
  });

  test(`${ac('#316/I316-5')} after logout and signing back in, /admin/users shows the step-up prompt again`, async ({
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
    await adminPage.context().clearCookies();
    await signInWithEmailCode(adminPage, account);
    const status = await openAdminUsers(adminPage);
    expect(isFiveXx(status), `/admin/users returned ${status}`).toBe(false);
    await expect(stepUpPrompt(adminPage)).toBeVisible();
    await expect(usersHeading(adminPage)).toHaveCount(0);
  });

  test(`${ac('#316/I316-4')} a learner and a business user cannot open /admin/users or the step-up routes`, async ({
    talentPage,
    businessPage,
  }) => {
    const talent = requireAccount('talent');
    const business = requireAccount('business');
    await expectStepUpRoutesForbidden(talentPage.request, talent);
    await expectStepUpRoutesForbidden(businessPage.request, business);
    await expectAdminUsersRefused(talentPage);
    await expectAdminUsersRefused(businessPage);
  });
});
