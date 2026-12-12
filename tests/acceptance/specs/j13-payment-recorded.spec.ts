// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// J13 A business marks a paid-task winner paid. F-43, F-50.
import type { APIRequestContext } from '@playwright/test';
import { ac, journey } from '../support/ac';
import { SEED } from '../support/data';
import { expect, test } from '../support/fixtures';
import { ensureCurrentSponsor } from '../support/sponsor';

interface PaymentEntry {
  readonly txId: string;
  readonly amount: number;
  readonly tranche: number;
  readonly recordedBy: string | undefined;
  readonly recordedAt: string | undefined;
}

interface Submission {
  readonly id: string;
  readonly isWinner: boolean;
  readonly isPaid: boolean | undefined;
  readonly paymentDetails: readonly PaymentEntry[] | null | undefined;
}

const ADD_PAYMENT = '/api/sponsor-dashboard/submission/add-payment';
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T/;

async function listingSubmissions(
  request: APIRequestContext,
  slug: string,
): Promise<readonly Submission[]> {
  const response = await request.get(
    `/api/sponsor-dashboard/${slug}/submissions`,
  );
  expect(response.status(), slug).toBe(200);
  return (await response.json()) as readonly Submission[];
}

async function paidProjectWinner(
  request: APIRequestContext,
): Promise<Submission> {
  const rows = await listingSubmissions(request, SEED.paidProject.slug);
  const winner = rows.find((row) => row.id === SEED.paidProjectWinnerId);
  expect(winner, 'qa-paid-project winner').toBeDefined();
  return winner as Submission;
}

async function recordTranche(
  request: APIRequestContext,
  amount: number,
  tranche: number,
  txId: string,
): Promise<{ readonly status: number; readonly body: string }> {
  const response = await request.post(ADD_PAYMENT, {
    data: {
      id: SEED.paidProjectWinnerId,
      paymentDetails: [{ txId, amount, tranche }],
    },
  });
  return {
    status: response.status(),
    body: (await response.text()).slice(0, 240),
  };
}

function hasTx(row: Submission, txId: string): boolean {
  return (row.paymentDetails ?? []).some((entry) => entry.txId === txId);
}

test.describe('J13 payment recorded', { tag: ['@J13'] }, () => {
  test(`${journey(13)}${ac('#109/I109-7')} a member records two tranches; a repeated txId stays one entry`, async ({
    businessPage,
    talentPage,
    adminPage,
  }) => {
    await ensureCurrentSponsor(businessPage, SEED.sponsorAlpha.name);
    await ensureCurrentSponsor(adminPage, SEED.sponsorAlpha.name);
    const me = (await (await businessPage.request.get('/api/user')).json()) as {
      readonly id: string;
    };
    const tx1 = SEED.devnetPayments.txTranche1;
    const tx2 = SEED.devnetPayments.txTranche2;
    const pay = businessPage.request;

    let winner = await paidProjectWinner(pay);
    if (!hasTx(winner, tx1)) {
      const first = await recordTranche(pay, 500, 1, tx1);
      expect(first.status, `tranche 1 ${first.status} ${first.body}`).toBe(200);
    }

    winner = await paidProjectWinner(pay);
    const afterFirst = JSON.stringify(winner.paymentDetails);
    const tx1Rows = (winner.paymentDetails ?? []).filter(
      (entry) => entry.txId === tx1,
    );
    expect(tx1Rows, 'TX1 entries after first record').toHaveLength(1);
    expect(tx1Rows[0]?.amount).toBe(500);
    expect(tx1Rows[0]?.tranche).toBe(1);
    expect(tx1Rows[0]?.recordedBy).toBe(me.id);
    expect(tx1Rows[0]?.recordedAt ?? '').toMatch(ISO_INSTANT);
    if (!hasTx(winner, tx2)) {
      expect(winner.isPaid).toBe(false);
    }

    // I109-7: same request twice. Same txId is a 200 no-op (#369), not
    // necessarily an expected-tranche 400. Count entries either way.
    const retry = await recordTranche(pay, 500, 1, tx1);
    expect(
      [200, 400],
      `same txId retry ${retry.status} ${retry.body}`,
    ).toContain(retry.status);
    winner = await paidProjectWinner(pay);
    expect(
      (winner.paymentDetails ?? []).filter((entry) => entry.txId === tx1),
      'TX1 entries after retry',
    ).toHaveLength(1);
    expect(JSON.stringify(winner.paymentDetails)).toBe(afterFirst);
    expect(
      (winner.paymentDetails ?? []).find((entry) => entry.txId === tx1)?.amount,
    ).toBe(500);
    if (!hasTx(winner, tx2)) {
      expect(winner.isPaid).toBe(false);
    }
    const tranche1 = JSON.stringify(
      (winner.paymentDetails ?? []).find((entry) => entry.tranche === 1),
    );

    if (!hasTx(winner, tx2)) {
      const second = await recordTranche(pay, 300, 2, tx2);
      expect(second.status, `tranche 2 ${second.status} ${second.body}`).toBe(
        200,
      );
    }

    winner = await paidProjectWinner(pay);
    const details = winner.paymentDetails ?? [];
    expect(details, 'two tranche entries').toHaveLength(2);
    expect(
      JSON.stringify(details.find((entry) => entry.tranche === 1)),
      'tranche 1 unchanged',
    ).toBe(tranche1);
    const t2 = details.find((entry) => entry.tranche === 2);
    expect(t2?.txId).toBe(tx2);
    expect(t2?.amount).toBe(300);
    expect(t2?.recordedBy).toBe(me.id);
    expect(t2?.recordedAt ?? '').toMatch(ISO_INSTANT);
    expect(winner.isPaid).toBe(true);

    const wrongTranche = await recordTranche(
      pay,
      1,
      99,
      `qa-e2e-${Date.now().toString(36)}`,
    );
    expect(wrongTranche.status, 'expected-tranche').toBe(400);
    expect(wrongTranche.body.toLowerCase()).toMatch(/expected tranche/);
    expect(
      (await paidProjectWinner(pay)).paymentDetails ?? [],
      'wrong tranche writes nothing',
    ).toHaveLength(2);

    const dashboard = await paidProjectWinner(pay);
    expect(dashboard.isPaid, 'business dashboard').toBe(true);

    const adminWinner = await paidProjectWinner(adminPage.request);
    expect(adminWinner.isPaid, 'admin view').toBe(true);
    expect(adminWinner.paymentDetails ?? []).toHaveLength(2);

    const check = await talentPage.request.get(
      `/api/submission/check?listingId=${SEED.paidProject.id}`,
    );
    expect(check.status()).toBe(200);
    const talent = (await check.json()) as {
      readonly isPaid: boolean | undefined;
    };
    expect(talent.isPaid, 'winner earnings isPaid').toBe(true);
    const stats = await talentPage.request.get('/api/user/stats');
    expect(stats.status()).toBe(200);
    const earnings = (await stats.json()) as {
      readonly totalWinnings: number | undefined;
      readonly wins: number | undefined;
    };
    expect(earnings.totalWinnings ?? 0).toBeGreaterThanOrEqual(800);
    expect(earnings.wins ?? 0).toBeGreaterThan(0);
  });

  test(`${journey(13)} the recorded payment shows in the winner earnings`, async ({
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

  test(`${journey(13)} a talent, an agent and a member of another business get 403 and nothing changes`, async ({
    businessPage,
    talentPage,
    request,
  }) => {
    const rows = (await (
      await businessPage.request.get(
        `/api/sponsor-dashboard/${SEED.winnersBounty.slug}/submissions`,
      )
    ).json()) as Submission[];
    const winner = rows.find((row) => row.isWinner);
    expect(winner).toBeDefined();
    const before = JSON.stringify(rows);
    const body = {
      id: winner?.id,
      paymentDetails: [
        { txId: `qa-e2e-${Date.now().toString(36)}`, amount: 1, tranche: 1 },
      ],
    };
    const talent = await talentPage.request.post(
      '/api/sponsor-dashboard/submission/add-payment',
      { data: body },
    );
    expect(talent.status(), 'talent').toBe(403);

    const registered = await request.post('/api/agents', {
      data: { name: `QA J13 Agent ${Date.now().toString(36)}` },
    });
    expect(registered.status()).toBe(201);
    const agent = (await registered.json()) as { apiKey: string };
    const agentPay = await request.post(
      '/api/sponsor-dashboard/submission/add-payment',
      {
        data: body,
        headers: { Authorization: `Bearer ${agent.apiKey}` },
      },
    );
    expect([401, 403], 'agent').toContain(agentPay.status());

    const other = await businessPage.request.post(
      '/api/sponsor-dashboard/listings/verify-external-payment',
      {
        data: {
          listingId: SEED.betaBounty.id,
          paymentLinks: [
            {
              submissionId: winner?.id,
              txId: 'qa-other-business',
              link: 'https://example.com/tx/qa-other-business',
              isVerified: false,
            },
          ],
        },
      },
    );
    expect(other.status(), 'other business').toBe(403);

    const after = await businessPage.request.get(
      `/api/sponsor-dashboard/${SEED.winnersBounty.slug}/submissions`,
    );
    expect(JSON.stringify(await after.json())).toBe(before);
  });

  test(`${journey(13)} a non-winner and a wrong tranche are refused and write nothing`, async ({
    businessPage,
  }) => {
    const rows = (await (
      await businessPage.request.get(
        `/api/sponsor-dashboard/${SEED.winnersBounty.slug}/submissions`,
      )
    ).json()) as Submission[];
    const winner = rows.find((row) => row.isWinner);
    const nonWinner = rows.find((row) => !row.isWinner);
    expect(winner).toBeDefined();
    const before = JSON.stringify(rows);
    const nonWinnerRes = await businessPage.request.post(
      '/api/sponsor-dashboard/submission/add-payment',
      {
        data: {
          id: nonWinner?.id ?? SEED.rejectedSubmissionId,
          paymentDetails: [
            {
              txId: `qa-e2e-${Date.now().toString(36)}`,
              amount: 1,
              tranche: 1,
            },
          ],
        },
      },
    );
    expect(nonWinnerRes.status(), 'non-winner').toBe(400);
    expect((await nonWinnerRes.text()).toLowerCase()).toMatch(
      /winner position/,
    );
    const tranche = await businessPage.request.post(
      '/api/sponsor-dashboard/submission/add-payment',
      {
        data: {
          id: winner?.id,
          paymentDetails: [
            {
              txId: `qa-e2e-${Date.now().toString(36)}`,
              amount: 1,
              tranche: 2,
            },
          ],
        },
      },
    );
    expect(tranche.status(), 'wrong tranche').toBe(400);
    expect((await tranche.text()).toLowerCase()).toMatch(
      /expected tranche|bounties only support/,
    );
    const after = await businessPage.request.get(
      `/api/sponsor-dashboard/${SEED.winnersBounty.slug}/submissions`,
    );
    expect(JSON.stringify(await after.json())).toBe(before);
  });
});
