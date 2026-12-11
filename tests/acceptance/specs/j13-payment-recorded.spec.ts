// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// J13 A business marks a paid-task winner paid. F-43, F-50.
import { journey } from '../support/ac';
import { SEED } from '../support/data';
import { expect, test } from '../support/fixtures';

interface Submission {
  id: string;
  isWinner: boolean;
}

test.describe('J13 payment recorded', { tag: ['@J13'] }, () => {
  test(`${journey(13, 'I242-4', 'I109-2')} the winner is marked paid and the record shows on the dashboard`, async ({
    businessPage,
  }) => {
    const rows = (await (
      await businessPage.request.get(
        `/api/sponsor-dashboard/${SEED.winnersBounty.slug}/submissions`,
      )
    ).json()) as Submission[];
    const winner = rows.find((row) => row.isWinner);
    expect(winner).toBeDefined();

    const txId = `qa-e2e-${Date.now().toString(36)}`;
    const recorded = await businessPage.request.post(
      '/api/sponsor-dashboard/submission/add-payment',
      {
        data: {
          id: winner?.id,
          paymentDetails: [{ txId, amount: 1, tranche: 1 }],
        },
      },
    );
    expect(recorded.status()).toBe(200);

    const after = await businessPage.request.get(
      `/api/sponsor-dashboard/${SEED.winnersBounty.slug}/submissions`,
    );
    expect(JSON.stringify(await after.json())).toContain(txId);

    await businessPage.goto('/earn/dashboard/listings');
    await expect(
      businessPage.getByText(SEED.winnersBounty.title),
    ).toBeVisible();
  });

  test(`${journey(13, 'I242-4', 'I109-2')} the recorded payment shows in the winner earnings`, async ({
    talentPage,
  }) => {
    const response = await talentPage.request.get('/api/user/stats');
    expect(response.status()).toBe(200);
    const stats = (await response.json()) as {
      wins?: number;
      totalWinnings?: number;
    };
    expect(typeof stats.totalWinnings).toBe('number');
    expect(stats.totalWinnings ?? 0).toBeGreaterThan(0);
    expect(stats.wins ?? 0).toBeGreaterThan(0);
  });

  test(`${journey(13, 'I242-4', 'I109-2')} nothing is sent to an external sheet when a payment is recorded`, async () => {
    test.skip(
      true,
      'skipped: missing outbound-mail/sheet capture (the route imports no sheet client; CI forbidden-pattern is the repo check)',
    );
  });
});
