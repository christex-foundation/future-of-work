// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Observable R0 admin step-up contract for #316: GET /admin/users plus
// POST /api/me/step-up/init, POST /api/me/step-up, POST /api/me/logout.
import type {
  APIRequestContext,
  APIResponse,
  Locator,
  Page,
} from '@playwright/test';
import { expect } from '@playwright/test';
import type { Account } from './env';

export const STEP_UP_INIT_PATH = '/api/me/step-up/init';
export const STEP_UP_PATH = '/api/me/step-up';
export const LOGOUT_PATH = '/api/me/logout';
export const ADMIN_USERS_PATH = '/admin/users';

export const STEP_UP_HEADING = 'Enter the emailed code';
export const USERS_HEADING = 'Users';
export const FORBIDDEN_HEADING = 'You do not have access';

export interface InspectedResponse {
  readonly status: number;
  readonly location: string | undefined;
  readonly body: unknown;
}

export function isFiveXx(status: number): boolean {
  return status >= 500 && status <= 599;
}

export function stepUpPrompt(page: Page): Locator {
  return page.getByRole('heading', { name: STEP_UP_HEADING });
}

export function usersHeading(page: Page): Locator {
  return page.getByRole('heading', { name: USERS_HEADING, exact: true });
}

export function forbiddenHeading(page: Page): Locator {
  return page.getByRole('heading', { name: FORBIDDEN_HEADING });
}

/** R0 `/admin/users` has no user table. Empty is the list-not-rendered check. */
export function userRows(page: Page): Locator {
  return page.locator('table tbody tr');
}

export async function inspectResponse(
  response: APIResponse,
): Promise<InspectedResponse> {
  const status = response.status();
  const location = response.headers().location;
  const contentType = response.headers()['content-type'] ?? '';
  if (contentType.includes('json')) {
    return { status, location, body: await response.json() };
  }
  const text = await response.text();
  if (text.length === 0) {
    return { status, location, body: null };
  }
  try {
    return { status, location, body: JSON.parse(text) as unknown };
  } catch {
    return { status, location, body: null };
  }
}

/**
 * Second-factor emailed code from the Privy test login. Not login itself.
 * ADR-0006: a fresh iat is not proof of step-up.
 */
export async function completeStepUp(
  request: APIRequestContext,
  account: Account,
): Promise<InspectedResponse> {
  await request.post(STEP_UP_INIT_PATH, { maxRedirects: 0 });
  const response = await request.post(STEP_UP_PATH, {
    data: { code: account.otp },
    maxRedirects: 0,
  });
  return inspectResponse(response);
}

export async function openAdminUsers(page: Page): Promise<number> {
  const response = await page.goto(ADMIN_USERS_PATH, {
    waitUntil: 'domcontentloaded',
  });
  return response?.status() ?? 0;
}

/**
 * I316-4: 403, a redirect off `/admin/users`, or a refusal page with no
 * admin users list and no step-up prompt. A 5xx is never a pass. A 404
 * is the missing-feature fail.
 */
export async function expectAdminUsersRefused(page: Page): Promise<void> {
  const status = await openAdminUsers(page);
  expect(isFiveXx(status), `/admin/users returned ${status}`).toBe(false);
  expect(status, '/admin/users is missing').not.toBe(404);
  if (status === 403) {
    await expect(usersHeading(page)).toHaveCount(0);
    await expect(stepUpPrompt(page)).toHaveCount(0);
    return;
  }
  if (status >= 300 && status < 400) {
    expect(new URL(page.url()).pathname).not.toBe(ADMIN_USERS_PATH);
    return;
  }
  await expect(usersHeading(page)).toHaveCount(0);
  await expect(stepUpPrompt(page)).toHaveCount(0);
  await expect(userRows(page)).toHaveCount(0);
  const forbidden = await forbiddenHeading(page).count();
  expect(forbidden, 'expected a refusal, not admin content').toBeGreaterThan(0);
}
