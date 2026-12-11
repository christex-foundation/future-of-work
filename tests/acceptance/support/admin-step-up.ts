// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Observable R0 admin step-up contract for #316: GET /admin/users plus
// POST /api/me/step-up/init, POST /api/me/step-up, POST /api/me/logout.
import type {
  APIRequestContext,
  APIResponse,
  Locator,
  Page,
  Response,
} from '@playwright/test';
import { expect } from '@playwright/test';
import { SEED } from './data';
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

export interface CanaryHit {
  readonly canary: string;
  readonly url: string;
}

/**
 * Seeded usernames that must not appear before step-up, and must appear
 * after. Synthetic only. Non-empty by construction. Excludes `qa-admin`
 * and `qa-sponsor-alpha` because GET /api/user for the signed-in admin
 * already carries those as username / currentSponsor.slug.
 */
export function userRecordCanaries(): readonly string[] {
  const canaries: readonly string[] = [
    ...SEED.talentUsernames,
    SEED.businessUsername,
  ];
  if (canaries.length === 0) {
    throw new Error('user record canary list is empty');
  }
  return canaries;
}

export function findCanariesInText(
  text: string,
  url: string,
  canaries: readonly string[] = userRecordCanaries(),
): readonly CanaryHit[] {
  const hits: CanaryHit[] = [];
  for (const canary of canaries) {
    if (text.includes(canary)) {
      hits.push({ canary, url });
    }
  }
  return hits;
}

export function formatCanaryHits(hits: readonly CanaryHit[]): string {
  if (hits.length === 0) {
    return 'no canaries';
  }
  return hits.map((hit) => `${hit.canary} at ${hit.url}`).join('; ');
}

function isScannableResponse(response: Response): boolean {
  const type = response.request().resourceType();
  if (type === 'document' || type === 'fetch' || type === 'xhr') {
    return true;
  }
  const contentType = (response.headers()['content-type'] ?? '').toLowerCase();
  if (
    contentType.includes('text/html') ||
    contentType.includes('application/json') ||
    contentType.includes('text/x-component') ||
    contentType.includes('text/plain')
  ) {
    return true;
  }
  const rsc = response.headers().rsc ?? '';
  return rsc.length > 0;
}

/**
 * Scan document, fetch/XHR JSON, RSC/flight, and the final HTML for seed
 * usernames. Failure text is canary + URL only — never the body.
 */
export async function collectUserRecordHits(
  page: Page,
  run: () => Promise<void>,
): Promise<readonly CanaryHit[]> {
  const canaries = userRecordCanaries();
  const hits: CanaryHit[] = [];
  const seen = new Set<string>();
  const pending: Promise<void>[] = [];

  const recordHits = (text: string, url: string): void => {
    for (const hit of findCanariesInText(text, url, canaries)) {
      const key = `${hit.canary}\0${hit.url}`;
      if (!seen.has(key)) {
        seen.add(key);
        hits.push(hit);
      }
    }
  };

  const onResponse = (response: Response): void => {
    if (!isScannableResponse(response)) {
      return;
    }
    pending.push(
      (async (): Promise<void> => {
        try {
          recordHits(await response.text(), response.url());
        } catch {
          return;
        }
      })(),
    );
  };

  page.on('response', onResponse);
  try {
    await run();
    await Promise.all(pending);
    recordHits(await page.content(), page.url());
  } finally {
    page.off('response', onResponse);
  }
  return hits;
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
 * I316-4 step-up routes: learner/business get 403, never 5xx.
 */
export async function expectStepUpRoutesForbidden(
  request: APIRequestContext,
  account: Account,
): Promise<void> {
  const init = await request.post(STEP_UP_INIT_PATH, { maxRedirects: 0 });
  expect(isFiveXx(init.status()), `init ${init.status()}`).toBe(false);
  expect(init.status(), STEP_UP_INIT_PATH).toBe(403);
  const verify = await request.post(STEP_UP_PATH, {
    data: { code: account.otp },
    maxRedirects: 0,
  });
  expect(isFiveXx(verify.status()), `step-up ${verify.status()}`).toBe(false);
  expect(verify.status(), STEP_UP_PATH).toBe(403);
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
