// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import fs from 'node:fs';
import path from 'node:path';
import type { Browser, BrowserContext, Page } from '@playwright/test';
import { expect } from '@playwright/test';
import type { Account, Role } from './env';
import { accountFor, authIsRequired } from './env';
import { attachProtectionBypassRoute } from './protection-bypass';

const AUTH_DIR = path.join(process.cwd(), 'tests/acceptance/.auth');
const MAX_AGE_MS = 25 * 60 * 1000;
const SIGN_IN_WAIT_MS = 2_000;
const SIGN_IN_EXPECT_MS = 15_000;
const OTP_INPUT = '[data-slot="input-otp"]';

/**
 * Drop the current trace chunk so OTP keystrokes are not recorded, then
 * start a new chunk. No-ops when Playwright is not tracing.
 */
async function withOtpTracingPaused(
  page: Page,
  run: () => Promise<void>,
): Promise<void> {
  const tracing = page.context().tracing;
  let paused = false;
  try {
    await tracing.stopChunk();
    paused = true;
  } catch {
    paused = false;
  }
  try {
    await run();
  } finally {
    if (paused) {
      try {
        await tracing.startChunk();
      } catch {
        // Tracing may have been stopped by the runner.
      }
    }
  }
}

/** Types the email-code without recording the keystrokes in a trace. */
export async function enterOtp(page: Page, otp: string): Promise<void> {
  await withOtpTracingPaused(page, async () => {
    await page.locator(OTP_INPUT).pressSequentially(otp);
  });
}

/**
 * #346 puts Continue with Email behind a Sign in tap on /earn/signin.
 * Pre-#346 the email dialog is already open. Click Sign in only if it
 * appears within a short wait.
 */
export async function tapEarnSignInIfPresent(
  page: Page,
  timeoutMs = SIGN_IN_WAIT_MS,
): Promise<void> {
  const signIn = page.getByRole('button', { name: 'Sign in', exact: true });
  try {
    await signIn.waitFor({ state: 'visible', timeout: timeoutMs });
  } catch {
    return;
  }
  await signIn.click();
}

async function openEmailCodeDialog(page: Page): Promise<void> {
  await tapEarnSignInIfPresent(page);
  await page.getByRole('button', { name: 'Continue with Email' }).click();
}

interface StoredCookie {
  readonly name: string | undefined;
  readonly value: string | undefined;
  readonly expires: number | undefined;
}

export function authFile(role: Role, baseURL: string): string {
  const host = new URL(baseURL).hostname.toLowerCase();
  return path.join(AUTH_DIR, `${role}-${host}.json`);
}

function hasUsablePrivyToken(file: string): boolean {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as {
      cookies?: StoredCookie[];
    };
    const token = parsed.cookies?.find(
      (cookie) =>
        cookie.name === 'privy-token' && (cookie.value ?? '').length > 0,
    );
    if (token === undefined) {
      return false;
    }
    // Playwright: -1 is a session cookie. A positive expires is unix seconds.
    if (typeof token.expires === 'number' && token.expires > 0) {
      return token.expires * 1000 > Date.now();
    }
    return true;
  } catch {
    return false;
  }
}

export async function hasSessionCookie(page: Page): Promise<boolean> {
  return (await page.context().cookies()).some(
    (cookie) =>
      (cookie.name === 'privy-token' || cookie.name === 'session') &&
      cookie.value.length > 0,
  );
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
  await openEmailCodeDialog(page);
  await page.getByPlaceholder('Enter your email address').fill(account.email);
  await page.getByRole('button', { name: 'Continue →' }).click();
  await expect(page.getByRole('heading', { name: 'Enter OTP' })).toBeVisible({
    timeout: SIGN_IN_EXPECT_MS,
  });
  await enterOtp(page, account.otp);
  await expect
    .poll(
      async () =>
        (await page.context().cookies()).some(
          (cookie) => cookie.name === 'privy-token' && cookie.value.length > 0,
        ),
      { timeout: SIGN_IN_EXPECT_MS },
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
  await openEmailCodeDialog(page);
  await page.getByPlaceholder('Enter your email address').fill(account.email);
  await page.getByRole('button', { name: 'Continue →' }).click();
  await expect(page.getByRole('heading', { name: 'Enter OTP' })).toBeVisible({
    timeout: SIGN_IN_EXPECT_MS,
  });
  await enterOtp(page, wrong);
  await expect(page.getByText('Invalid code. Please try again.')).toBeVisible({
    timeout: SIGN_IN_EXPECT_MS,
  });
}

function freshSessionExists(role: Role, baseURL: string): boolean {
  const file = authFile(role, baseURL);
  try {
    if (Date.now() - fs.statSync(file).mtimeMs >= MAX_AGE_MS) {
      return false;
    }
    return hasUsablePrivyToken(file);
  } catch {
    return false;
  }
}

/**
 * A browser context signed in as the role. Signs in once per role and
 * host and reuses the saved state for 25 minutes when it still holds a
 * usable privy-token. Returns undefined when the role's variables are
 * unset and E2E_REQUIRE_AUTH is not 1. Throws when they are unset and
 * E2E_REQUIRE_AUTH is 1.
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
  const file = authFile(role, baseURL);
  if (!freshSessionExists(role, baseURL)) {
    const seedContext = await browser.newContext({ baseURL });
    await attachProtectionBypassRoute(seedContext, baseURL);
    const page = await seedContext.newPage();
    await signInWithEmailCode(page, account);
    fs.mkdirSync(AUTH_DIR, { recursive: true });
    await seedContext.storageState({ path: file });
    await seedContext.close();
  }
  const context = await browser.newContext({ baseURL, storageState: file });
  await attachProtectionBypassRoute(context, baseURL);
  return context;
}
