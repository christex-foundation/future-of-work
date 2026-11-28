import { expect, test } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

import {
  employer2AuthFile,
  employerAuthFile,
  talentAuthFile,
} from '../auth-files';
import {
  rejectEmailCode,
  signInWithEmailCode,
  wrongEmailCode,
} from '../helpers/auth';
import { findUserByPrivyDid } from '../read-db';
import { missingE2eSecrets, requireE2eAccounts } from '../secrets';

test.describe.configure({ mode: 'serial' });

test('talent signs in with an email code', async ({ page, browser }) => {
  await page.goto('/earn/signin');
  await expect(
    page.getByRole('button', { name: 'Continue with Email' }),
  ).toBeVisible();

  const missing = missingE2eSecrets();
  if (missing.length > 0) {
    throw new Error(
      `Privy test secrets are missing: ${missing.join(', ')}. The e2e job does not skip. Add these GitHub Actions secrets for the dedicated Privy test app. See tests/e2e/README.md.`,
    );
  }

  const accounts = requireE2eAccounts();
  const talentDid = await signInWithEmailCode(
    page,
    accounts.talentEmail,
    accounts.otp,
  );

  await expect
    .poll(() => findUserByPrivyDid(talentDid)?.email ?? '')
    .toBe(accounts.talentEmail);

  await mkdir(path.dirname(talentAuthFile), { recursive: true });
  await page.context().storageState({ path: talentAuthFile });

  const employerContext = await browser.newContext();
  const employerPage = await employerContext.newPage();
  try {
    const employerDid = await signInWithEmailCode(
      employerPage,
      accounts.employerEmail,
      accounts.otp,
    );
    await expect
      .poll(() => findUserByPrivyDid(employerDid)?.email ?? '')
      .toBe(accounts.employerEmail);
    await employerContext.storageState({ path: employerAuthFile });
  } finally {
    await employerContext.close();
  }
});

test('second employer signs in and the session is saved', async ({
  browser,
}) => {
  const accounts = requireE2eAccounts();
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    const employerDid = await signInWithEmailCode(
      page,
      accounts.employer2Email,
      accounts.otp,
    );
    await expect
      .poll(() => findUserByPrivyDid(employerDid)?.email ?? '')
      .toBe(accounts.employer2Email);
    await mkdir(path.dirname(employer2AuthFile), { recursive: true });
    await context.storageState({ path: employer2AuthFile });
  } finally {
    await context.close();
  }
});

test('a wrong email code is rejected', async ({ page }) => {
  const accounts = requireE2eAccounts();
  await rejectEmailCode(
    page,
    accounts.talentEmail,
    wrongEmailCode(accounts.otp),
  );
  await expect(page.getByRole('heading', { name: 'Enter OTP' })).toBeVisible();
});

test('sign-out ends the talent session', async ({ page }) => {
  const accounts = requireE2eAccounts();
  await signInWithEmailCode(page, accounts.talentEmail, accounts.otp);
  await page.goto('/earn/');
  await page.getByRole('button', { name: 'E2E', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Log out' }).click();

  await page.goto('/earn/dashboard/listings/');
  await expect(
    page.getByRole('button', { name: 'Continue with Email' }),
  ).toBeVisible();
  await expect(page.getByText('Listing Title')).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'E2E', exact: true }),
  ).toHaveCount(0);
});
