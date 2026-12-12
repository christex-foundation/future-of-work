// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { Locator, Page, TestInfo } from '@playwright/test';
import type { Role } from './env';
import { accountFor } from './env';

const ROLES: readonly Role[] = ['talent', 'business', 'admin'];

/**
 * Locators that may show an email, OTP, or token on a failure screenshot.
 */
export function failureMaskLocators(page: Page): Locator[] {
  const locators: Locator[] = [
    page.locator('input[type="email"]'),
    page.getByPlaceholder(/email/i),
    page.locator('[data-slot="input-otp"]'),
    page.locator('input[autocomplete="one-time-code"]'),
    page.getByText(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i),
  ];
  for (const role of ROLES) {
    const account = accountFor(role);
    if (account !== undefined) {
      locators.push(page.getByText(account.email, { exact: false }));
    }
  }
  return locators;
}

/**
 * On failure, write a masked screenshot. Built-in unmasked PNGs are
 * dropped by the CI scrubber before upload.
 */
export async function captureMaskedFailureScreenshot(
  page: Page,
  testInfo: TestInfo,
): Promise<void> {
  if (testInfo.status === testInfo.expectedStatus) {
    return;
  }
  if (page.isClosed()) {
    return;
  }
  try {
    await page.screenshot({
      path: testInfo.outputPath('failure-masked.png'),
      mask: failureMaskLocators(page),
      maskColor: '#111111',
    });
  } catch {
    // The page may have crashed after the failure.
  }
}
