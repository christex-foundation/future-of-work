// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// #316 / S5 admin step-up. Criteria I316-1 to I316-4. The feature is not
// on develop yet. Failures on staging are expected.
import { ac } from '../support/ac';
import {
  actionNamed,
  AUDIT_PATH,
  auditRowCount,
  completeStepUp,
  EXPORT_ACTION,
  isFiveXx,
  isStepUpRefusal,
  QUEUE_AND_ROLE_ACTIONS,
  readSnapshot,
  sendAdminAction,
  STEP_UP_GATED_ACTIONS,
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
  for (const action of QUEUE_AND_ROLE_ACTIONS) {
    test(`${ac('#316/I316-1')} ${action.name} without a fresh step-up is refused and nothing changes`, async ({
      adminPage,
    }) => {
      const before = await readSnapshot(adminPage.request, action.readPath);
      const inspected = await sendAdminAction(adminPage.request, action);
      expect(
        isFiveXx(inspected.status),
        `${action.path} returned ${inspected.status}`,
      ).toBe(false);
      expect(
        isStepUpRefusal(inspected),
        `${action.path} status ${inspected.status}`,
      ).toBe(true);
      const after = await readSnapshot(adminPage.request, action.readPath);
      expect(after).toEqual(before);
    });
  }

  test(`${ac('#316/I316-2')} after step-up, queue approve succeeds and writes an audit row`, async ({
    adminPage,
  }) => {
    const account = requireAccount('admin');
    const action = actionNamed('approve');
    const auditBefore = await readSnapshot(adminPage.request, AUDIT_PATH);
    await completeStepUp(adminPage.request, account);
    const inspected = await sendAdminAction(adminPage.request, action);
    expect(
      isFiveXx(inspected.status),
      `${action.path} returned ${inspected.status}`,
    ).toBe(false);
    expect(inspected.status).toBeGreaterThanOrEqual(200);
    expect(inspected.status).toBeLessThan(300);
    const auditAfter = await readSnapshot(adminPage.request, AUDIT_PATH);
    expect(auditAfter.status).toBe(200);
    expect(auditRowCount(auditAfter)).toBeGreaterThan(
      auditRowCount(auditBefore),
    );
  });

  test(`${ac('#316/I316-2')} after step-up, a role change succeeds and writes an audit row`, async ({
    adminPage,
  }) => {
    const account = requireAccount('admin');
    const action = actionNamed('role-change');
    const auditBefore = await readSnapshot(adminPage.request, AUDIT_PATH);
    await completeStepUp(adminPage.request, account);
    const inspected = await sendAdminAction(adminPage.request, action);
    expect(
      isFiveXx(inspected.status),
      `${action.path} returned ${inspected.status}`,
    ).toBe(false);
    expect(inspected.status).toBeGreaterThanOrEqual(200);
    expect(inspected.status).toBeLessThan(300);
    const auditAfter = await readSnapshot(adminPage.request, AUDIT_PATH);
    expect(auditAfter.status).toBe(200);
    expect(auditRowCount(auditAfter)).toBeGreaterThan(
      auditRowCount(auditBefore),
    );
  });

  test(`${ac('#316/I316-3')} a step-up older than 8 hours is refused for queue approve`, async ({
    adminPage,
  }) => {
    test.fixme(true, 'blocked: needs clock control (#316)');
    const account = requireAccount('admin');
    const action = actionNamed('approve');
    await completeStepUp(adminPage.request, account);
    const before = await readSnapshot(adminPage.request, action.readPath);
    const inspected = await sendAdminAction(adminPage.request, action);
    expect(isFiveXx(inspected.status)).toBe(false);
    expect(isStepUpRefusal(inspected)).toBe(true);
    const after = await readSnapshot(adminPage.request, action.readPath);
    expect(after).toEqual(before);
  });

  test(`${ac('#316/I316-3')} a step-up older than 15 minutes is refused for a role change`, async ({
    adminPage,
  }) => {
    test.fixme(true, 'blocked: needs clock control (#316)');
    const account = requireAccount('admin');
    const action = actionNamed('role-change');
    await completeStepUp(adminPage.request, account);
    const before = await readSnapshot(adminPage.request, action.readPath);
    const inspected = await sendAdminAction(adminPage.request, action);
    expect(isFiveXx(inspected.status)).toBe(false);
    expect(isStepUpRefusal(inspected)).toBe(true);
    const after = await readSnapshot(adminPage.request, action.readPath);
    expect(after).toEqual(before);
  });

  test(`${ac('#316/I316-3')} a step-up older than 15 minutes is refused for an export`, async ({
    adminPage,
  }) => {
    test.fixme(true, 'blocked: needs clock control (#316)');
    const account = requireAccount('admin');
    await completeStepUp(adminPage.request, account);
    const inspected = await sendAdminAction(adminPage.request, EXPORT_ACTION);
    expect(isFiveXx(inspected.status)).toBe(false);
    expect(isStepUpRefusal(inspected)).toBe(true);
  });

  test(`${ac('#316/I316-4')} a learner and a business user are 403 on step-up-gated actions after they attempt step-up`, async ({
    talentPage,
    businessPage,
  }) => {
    const talent = requireAccount('talent');
    const business = requireAccount('business');
    await completeStepUp(talentPage.request, talent);
    await completeStepUp(businessPage.request, business);
    for (const action of STEP_UP_GATED_ACTIONS) {
      const talentBefore = await readSnapshot(
        talentPage.request,
        action.readPath,
      );
      const talentResult = await sendAdminAction(talentPage.request, action);
      expect(
        isFiveXx(talentResult.status),
        `learner ${action.path} ${talentResult.status}`,
      ).toBe(false);
      expect(talentResult.status, `learner ${action.path}`).toBe(403);
      const talentAfter = await readSnapshot(
        talentPage.request,
        action.readPath,
      );
      expect(talentAfter, `learner ${action.name}`).toEqual(talentBefore);

      const businessBefore = await readSnapshot(
        businessPage.request,
        action.readPath,
      );
      const businessResult = await sendAdminAction(
        businessPage.request,
        action,
      );
      expect(
        isFiveXx(businessResult.status),
        `business ${action.path} ${businessResult.status}`,
      ).toBe(false);
      expect(businessResult.status, `business ${action.path}`).toBe(403);
      const businessAfter = await readSnapshot(
        businessPage.request,
        action.readPath,
      );
      expect(businessAfter, `business ${action.name}`).toEqual(businessBefore);
    }
  });
});
