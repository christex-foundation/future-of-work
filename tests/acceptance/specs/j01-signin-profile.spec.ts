// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// J1 Sign in by emailed code and complete the talent profile.
// F-01, F-03, F-13.
import type { CDPSession } from '@playwright/test';
import { journey } from '../support/ac';
import { accountFor, authIsRequired, missingVars } from '../support/env';
import { expect, test } from '../support/fixtures';
import {
  hasSessionCookie,
  submitWrongCode,
  tapEarnSignInIfPresent,
} from '../support/session';

const KBPS_400 = 50_000;
const LATENCY_MS = 300;
const SIGN_IN_MAX_MS = 10_000;

test.describe('J1 sign in and profile', { tag: ['@J1'] }, () => {
  test(`${journey(1)} the sign-in dialog offers the email-code route`, {
    tag: ['@public'],
  }, async ({ page }) => {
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

  test(`${journey(1)} a wrong code is refused with a plain message`, async ({
    page,
  }) => {
    const account = accountFor('talent');
    if (account === undefined) {
      if (authIsRequired()) {
        throw new Error('Privy test login for talent is not configured');
      }
      test.skip(true, `blocked: set ${missingVars('talent').join(' and ')}`);
      return;
    }
    await submitWrongCode(page, account);
    await expect(
      page
        .getByRole('button', { name: /resend/i })
        .or(page.getByRole('link', { name: /resend/i })),
    ).toBeVisible();
    expect(await hasSessionCookie(page)).toBe(false);
    const message =
      (await page.getByText('Invalid code. Please try again.').textContent()) ??
      '';
    expect(message).not.toMatch(
      /prisma|PRIVY_|UNAUTHORIZED|ECONN|sqlstate|internal server error/i,
    );
  });

  test(`${journey(1)} at 400 kbps and 300 ms latency sign-in completes within 10 s of entering the code`, async ({
    page,
  }) => {
    const account = accountFor('talent');
    if (account === undefined) {
      if (authIsRequired()) {
        throw new Error('Privy test login for talent is not configured');
      }
      test.skip(true, `blocked: set ${missingVars('talent').join(' and ')}`);
      return;
    }
    const session: CDPSession = await page.context().newCDPSession(page);
    await session.send('Network.enable');
    await session.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: LATENCY_MS,
      downloadThroughput: KBPS_400,
      uploadThroughput: KBPS_400,
    });
    await page.goto('/earn/signin');
    await tapEarnSignInIfPresent(page, 15_000);
    await expect(
      page.getByRole('button', { name: 'Continue with Email' }),
    ).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: 'Continue with Email' }).click();
    const emailField = page.getByPlaceholder('Enter your email address');
    await expect(emailField).toBeVisible({ timeout: 15_000 });
    await emailField.fill(account.email);
    await page.getByRole('button', { name: 'Continue →' }).click();
    await expect(page.getByRole('heading', { name: 'Enter OTP' })).toBeVisible({
      timeout: 15_000,
    });
    await page
      .locator('[data-slot="input-otp"]')
      .pressSequentially(account.otp);
    const started = Date.now();
    await expect
      .poll(async () => hasSessionCookie(page), {
        timeout: SIGN_IN_MAX_MS,
      })
      .toBe(true);
    expect(Date.now() - started).toBeLessThan(SIGN_IN_MAX_MS);
  });

  test(`${journey(1)} a correct code signs the talent in and the session reads back`, async ({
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

  test(`${journey(1)} the signed-in talent sees the Edit Profile control on their own page`, async ({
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

  test(`${journey(1)} a new user completes the talent profile and sees no hub or district question`, async () => {
    test.skip(
      true,
      'skipped: missing unused Privy test login (the seeded talent is not new after first sign-in)',
    );
  });
});
