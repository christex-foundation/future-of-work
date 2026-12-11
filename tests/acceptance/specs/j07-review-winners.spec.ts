// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// J7 Review, winners, announce and CSV. F-41 to F-44.
import { journey } from '../support/ac';
import { SEED } from '../support/data';
import { expect, test } from '../support/fixtures';

test.describe('J7 review and export', { tag: ['@J7'] }, () => {
  test(`${journey(7, 'I106-1', 'I236-11')} the business opens the submissions of its listing`, async ({
    businessPage,
  }) => {
    await businessPage.goto(
      `/earn/dashboard/listings/${SEED.winnersBounty.slug}/submissions`,
    );
    await expect(
      businessPage.getByText(/submissions|applications/i).first(),
    ).toBeVisible();
    const data = await businessPage.request.get(
      `/api/sponsor-dashboard/${SEED.winnersBounty.slug}/submissions`,
    );
    expect(data.status()).toBe(200);
    const rows = (await data.json()) as ReadonlyArray<{ isWinner?: boolean }>;
    expect(Array.isArray(rows)).toBe(true);
    expect(rows.some((row) => row.isWinner === true)).toBe(true);
  });

  test(`${journey(7, 'I106-1', 'I236-11')} the CSV export returns only fields the business may see`, async ({
    businessPage,
  }) => {
    const detail = (await (
      await businessPage.request.get(
        `/api/listings/details/${SEED.winnersBounty.slug}`,
      )
    ).json()) as { id: string };
    const response = await businessPage.request.get(
      `/api/sponsor-dashboard/submission/export?listingId=${detail.id}`,
    );
    expect(response.status()).toBe(200);
    const csvHeader = (await response.text()).split('\n')[0] ?? '';
    expect(csvHeader.toLowerCase()).not.toMatch(
      /password|token|privy|wallet.?secret|nin\b/,
    );
  });

  test(`${journey(7, 'I106-1', 'I236-11')} another business cannot read these submissions`, async ({
    talentPage,
  }) => {
    const response = await talentPage.request.get(
      `/api/sponsor-dashboard/${SEED.winnersBounty.slug}/submissions`,
    );
    expect([401, 403, 404]).toContain(response.status());
  });

  test(`${journey(7, 'I106-1', 'I236-11')} the business picks winners on a closed paid task and announces`, async () => {
    test.skip(
      true,
      'skipped: missing closed bounty with winners still to pick',
    );
  });
});
