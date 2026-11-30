import { expect, type BrowserContext, type Page } from '@playwright/test';

import { ABSENCE_WATCH_MS, expectNeverVisible } from './expect-never-visible';

/** Planned admin screen from the data-flow API table (`/api/admin/*` for users). */
export const ADMIN_PAGE = '/admin/users/';

/** Assumed name. ADR-0006 describes the cookie but does not name it. */
export const STEP_UP_COOKIE = 'sldtp-step-up';

export const STEP_UP_HEADING = 'Enter the emailed code';
export const STEP_UP_CODE_LABEL = 'Emailed code';
export const ADMIN_HEADING = 'Users';
export const ACCESS_DENIED_HEADING = 'You do not have access';
export const MISSING_CODE_TEXT = 'Enter the code from your email.';
export const WRONG_CODE_TEXT = 'That code was not accepted.';

/** 8 hours. The 15-minute role-change and export window is not asserted here. */
export const MAX_STEP_UP_AGE_SECONDS = 8 * 60 * 60;

/**
 * The emailed code is already sent when the prompt opens. There is no Send button.
 */
export async function enterStepUpCode(page: Page, code: string): Promise<void> {
  await expect(
    page.getByRole('heading', { name: STEP_UP_HEADING }),
  ).toBeVisible();
  await page.getByLabel(STEP_UP_CODE_LABEL).fill(code);
}

/** The privileged screen stays hidden while the second-code prompt is showing. */
export async function expectPrivilegedActionBlocked(page: Page): Promise<void> {
  await expect(
    page.getByRole('heading', { name: STEP_UP_HEADING }),
  ).toBeVisible();
  await expectNeverVisible(
    page.getByRole('heading', { name: ADMIN_HEADING }),
    ABSENCE_WATCH_MS,
  );
}

/**
 * The step-up cookie the browser stored: HttpOnly, SameSite=Strict, and a
 * remaining lifetime of 8 hours or less. Secure is set only on https.
 */
export async function expectStepUpCookie(
  context: BrowserContext,
  baseURL: string,
): Promise<void> {
  const cookies = await context.cookies();
  const cookie = cookies.find((item) => item.name === STEP_UP_COOKIE);
  if (!cookie) {
    throw new Error('Step-up cookie was not set');
  }

  expect(cookie.httpOnly).toBe(true);
  expect(cookie.sameSite).toBe('Strict');
  // Secure is set only over HTTPS, including staging and production.
  // Skip it when the Playwright baseURL is http, which is this harness.
  if (new URL(baseURL).protocol === 'https:') {
    expect(cookie.secure).toBe(true);
  }

  const remainingSeconds = cookie.expires - Date.now() / 1000;
  expect(remainingSeconds).toBeGreaterThan(0);
  expect(remainingSeconds).toBeLessThanOrEqual(MAX_STEP_UP_AGE_SECONDS);
}
