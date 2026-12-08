// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// J7 Review, winners, announce and CSV. F-41 to F-44.
import { SEED } from '../support/data';
import { expect, test } from '../support/fixtures';

test.describe('J7 review and export', () => {
  test('the business opens the submissions of its listing', async ({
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
  });

  test('the CSV export returns only fields the business may see', async ({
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
    const header = (await response.text()).split('\n')[0] ?? '';
    expect(header.toLowerCase()).not.toMatch(
      /password|token|privy|wallet.?secret|nin\b/,
    );
  });

  test('another business cannot read these submissions', async ({
    talentPage,
  }) => {
    const response = await talentPage.request.get(
      `/api/sponsor-dashboard/${SEED.winnersBounty.slug}/submissions`,
    );
    expect([401, 403, 404]).toContain(response.status());
  });

  // The seed has one winners-announced bounty and no closed bounty with
  // winners still to pick, so pick, announce and notify has no fixture.
  test.fixme('the business picks winners on a closed paid task and announces', async () => {});

  // Needs the audit log to read back (S8 waiver covers payment recording only).
  test.fixme('an export is written to the audit log', async () => {});
});
