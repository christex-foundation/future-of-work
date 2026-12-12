// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { Browser, Page, TestInfo } from '@playwright/test';
import { test as base } from '@playwright/test';
import type { Role } from './env';
import { missingVars, targetBaseUrl } from './env';
import { captureMaskedFailureScreenshot } from './failure-screenshot';
import {
  attachProtectionBypassRoute,
  wrapRequestContext,
} from './protection-bypass';
import { contextFor } from './session';

type Roles = { [R in Role as `${R}Page`]: Page };

interface RoleArgs {
  browser: Browser;
  baseURL: string | undefined;
}

function roleFixture(role: Role) {
  return async (
    { browser, baseURL }: RoleArgs,
    use: (page: Page) => Promise<void>,
    testInfo: TestInfo,
  ) => {
    const context = await contextFor(browser, role, baseURL ?? '');
    if (context === undefined) {
      testInfo.skip(
        true,
        `blocked: set ${missingVars(role).join(' and ')} (Privy test login for ${role})`,
      );
      return;
    }
    const page = await context.newPage();
    await use(page);
    await captureMaskedFailureScreenshot(page, testInfo);
    await context.close();
  };
}

/**
 * `talentPage`, `businessPage` and `adminPage` are signed in with the Privy
 * test logins. A test that uses one is skipped with a "blocked" reason when
 * the login is not configured, and fails when E2E_REQUIRE_AUTH=1.
 */
export const test = base.extend<Roles>({
  page: async ({ page }, use, testInfo) => {
    await use(page);
    await captureMaskedFailureScreenshot(page, testInfo);
  },
  context: async ({ context, baseURL }, use) => {
    await attachProtectionBypassRoute(context, baseURL ?? targetBaseUrl());
    await use(context);
  },
  request: async ({ request, baseURL }, use) => {
    await use(wrapRequestContext(request, baseURL ?? targetBaseUrl()));
  },
  talentPage: roleFixture('talent'),
  businessPage: roleFixture('business'),
  adminPage: roleFixture('admin'),
});

export { expect } from '@playwright/test';
