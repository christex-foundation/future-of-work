import { expect, test } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

import { adminAuthFile, talentAuthFile } from '../auth-files';
import { ABSENCE_WATCH_MS, expectNeverVisible } from '../expect-never-visible';
import { signInWithEmailCode, wrongEmailCode } from '../helpers/auth';
import { requireE2eAccounts } from '../secrets';
import {
  ACCESS_DENIED_HEADING,
  ADMIN_HEADING,
  ADMIN_PAGE,
  enterStepUpCode,
  expectPrivilegedActionBlocked,
  expectStepUpCookie,
  MISSING_CODE_TEXT,
  STEP_UP_COOKIE,
  STEP_UP_HEADING,
  WRONG_CODE_TEXT,
} from '../step-up';

test.describe.configure({ mode: 'serial' });

test('an admin email step-up lets the privileged action proceed', async ({
  page,
  baseURL,
}) => {
  const accounts = requireE2eAccounts();
  await signInWithEmailCode(page, accounts.adminEmail, accounts.otp);
  await page.goto(ADMIN_PAGE);
  await expectPrivilegedActionBlocked(page);

  await enterStepUpCode(page, accounts.otp);
  // The gated stub shows only this heading.
  await expect(
    page.getByRole('heading', { name: ADMIN_HEADING }),
  ).toBeVisible();
  await expectStepUpCookie(page.context(), baseURL ?? page.url());

  await mkdir(path.dirname(adminAuthFile), { recursive: true });
  await page.context().storageState({ path: adminAuthFile });
});

test('a missing or wrong step-up code is blocked', async ({ page }) => {
  const accounts = requireE2eAccounts();
  await signInWithEmailCode(page, accounts.adminEmail, accounts.otp);
  await page.goto(ADMIN_PAGE);
  await expectPrivilegedActionBlocked(page);

  await expect(page.getByText(MISSING_CODE_TEXT)).toBeVisible();
  await expectNeverVisible(
    page.getByRole('heading', { name: ADMIN_HEADING }),
    ABSENCE_WATCH_MS,
  );

  await enterStepUpCode(page, wrongEmailCode(accounts.otp));
  await expect(page.getByText(WRONG_CODE_TEXT)).toBeVisible();
  await expectPrivilegedActionBlocked(page);
});

test('a non-admin is refused on the admin route by direct URL', async ({
  browser,
}) => {
  const context = await browser.newContext({ storageState: talentAuthFile });
  const page = await context.newPage();
  try {
    await page.goto(ADMIN_PAGE);
    await expect(
      page
        .getByRole('heading', { name: ACCESS_DENIED_HEADING })
        .or(page.getByRole('heading', { name: /Fresh work on the board/ })),
    ).toBeVisible();
    await Promise.all([
      expectNeverVisible(
        page.getByRole('heading', { name: ADMIN_HEADING }),
        ABSENCE_WATCH_MS,
      ),
      expectNeverVisible(
        page.getByRole('heading', { name: STEP_UP_HEADING }),
        ABSENCE_WATCH_MS,
      ),
    ]);
  } finally {
    await context.close();
  }
});

test('a tampered or removed step-up cookie blocks the privileged action', async ({
  browser,
}) => {
  const context = await browser.newContext({ storageState: adminAuthFile });
  const page = await context.newPage();
  try {
    await context.clearCookies({ name: STEP_UP_COOKIE });
    await context.addCookies([
      {
        name: STEP_UP_COOKIE,
        value: 'tampered',
        domain: '127.0.0.1',
        path: '/',
        httpOnly: true,
        secure: false,
        sameSite: 'Lax',
        expires: Math.floor(Date.now() / 1000) + 60 * 60,
      },
    ]);
    await page.goto(ADMIN_PAGE);
    await expectPrivilegedActionBlocked(page);

    await context.clearCookies({ name: STEP_UP_COOKIE });
    await page.goto(ADMIN_PAGE);
    await expectPrivilegedActionBlocked(page);
  } finally {
    await context.close();
  }
});

test('logout clears the step-up cookie', async ({ browser }) => {
  const context = await browser.newContext({ storageState: adminAuthFile });
  const page = await context.newPage();
  try {
    await page.goto(ADMIN_PAGE);
    await expect(
      page.getByRole('heading', { name: ADMIN_HEADING }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Admin', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Log out' }).click();

    await page.goto(ADMIN_PAGE);
    await expect(
      page
        .getByRole('button', { name: 'Continue with Email' })
        .or(page.getByRole('heading', { name: ACCESS_DENIED_HEADING })),
    ).toBeVisible();
    await expectNeverVisible(
      page.getByRole('heading', { name: ADMIN_HEADING }),
      ABSENCE_WATCH_MS,
    );

    const cookies = await context.cookies();
    expect(cookies.some((cookie) => cookie.name === STEP_UP_COOKIE)).toBe(
      false,
    );
  } finally {
    await context.close();
  }
});
