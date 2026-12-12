// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';

interface UserSponsorRow {
  readonly sponsorId: string;
  readonly sponsor: { readonly name: string };
}

interface Me {
  readonly currentSponsor: { readonly name: string } | null;
}

/**
 * The business Privy login is a member of Alpha and Beta. Dashboard
 * writes use currentSponsorId, so Alpha listings need Alpha selected.
 */
export async function ensureCurrentSponsor(
  page: Page,
  name: string,
): Promise<void> {
  const listed = (await (
    await page.request.get('/api/user-sponsors')
  ).json()) as UserSponsorRow[];
  const row = listed.find((item) => item.sponsor.name === name);
  expect(row, name).toBeDefined();
  const me = (await (await page.request.get('/api/user')).json()) as Me;
  if (me.currentSponsor?.name === name) {
    return;
  }
  const switched = await page.request.post('/api/user/update', {
    data: { currentSponsorId: row?.sponsorId },
  });
  expect(switched.status()).toBe(200);
}
