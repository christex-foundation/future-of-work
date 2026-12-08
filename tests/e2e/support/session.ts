// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import fs from 'node:fs';
import path from 'node:path';
import type { Browser, BrowserContext, Page } from '@playwright/test';
import { expect } from '@playwright/test';
import type { Account, Role } from './env';
import { accountFor, authIsRequired } from './env';

const AUTH_DIR = path.join(process.cwd(), 'tests/e2e/.auth');
const MAX_AGE_MS = 25 * 60 * 1000;

export function authFile(role: Role): string {
  return path.join(AUTH_DIR, `${role}.json`);
}

/**
 * Walks the email-code dialog on /earn/signin. Uses the Privy test login
 * for the role. Stops when the Privy session cookie is set.
 */
export async function signInWithEmailCode(
  page: Page,
  account: Account,
): Promise<void> {
  await page.goto('/earn/signin');
  await page.getByRole('button', { name: 'Continue with Email' }).click();
  await page.getByPlaceholder('Enter your email address').fill(account.email);
  await page.getByRole('button', { name: 'Continue →' }).click();
  await expect(page.getByRole('heading', { name: 'Enter OTP' })).toBeVisible();
  await page.locator('[data-slot="input-otp"]').pressSequentially(account.otp);
  await expect
    .poll(async () =>
      (await page.context().cookies()).some(
        (cookie) => cookie.name === 'privy-token' && cookie.value.length > 0,
      ),
    )
    .toBe(true);
}

/** Same walk with a code Privy rejects. The dialog stays on the code step. */
export async function submitWrongCode(
  page: Page,
  account: Account,
): Promise<void> {
  const wrong = account.otp === '000000' ? '111111' : '000000';
  await page.goto('/earn/signin');
  await page.getByRole('button', { name: 'Continue with Email' }).click();
  await page.getByPlaceholder('Enter your email address').fill(account.email);
  await page.getByRole('button', { name: 'Continue →' }).click();
  await expect(page.getByRole('heading', { name: 'Enter OTP' })).toBeVisible();
  await page.locator('[data-slot="input-otp"]').pressSequentially(wrong);
  await expect(page.getByText('Invalid code. Please try again.')).toBeVisible();
}

function freshSessionExists(role: Role): boolean {
  try {
    return Date.now() - fs.statSync(authFile(role)).mtimeMs < MAX_AGE_MS;
  } catch {
    return false;
  }
}

/**
 * A browser context signed in as the role. Signs in once per role and
 * reuses the saved state for 25 minutes. Returns undefined when the
 * role's variables are unset and E2E_REQUIRE_AUTH is not 1. Throws when
 * they are unset and E2E_REQUIRE_AUTH is 1.
 */
export async function contextFor(
  browser: Browser,
  role: Role,
  baseURL: string,
): Promise<BrowserContext | undefined> {
  const account = accountFor(role);
  if (account === undefined) {
    if (authIsRequired()) {
      throw new Error(`Privy test login for ${role} is not configured`);
    }
    return undefined;
  }
  if (!freshSessionExists(role)) {
    const seedContext = await browser.newContext({ baseURL });
    const page = await seedContext.newPage();
    await signInWithEmailCode(page, account);
    fs.mkdirSync(AUTH_DIR, { recursive: true });
    await seedContext.storageState({ path: authFile(role) });
    await seedContext.close();
  }
  return browser.newContext({ baseURL, storageState: authFile(role) });
}
