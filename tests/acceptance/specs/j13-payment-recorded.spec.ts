// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// J13 A business marks a paid-task winner paid. F-43, F-50.
import type { APIRequestContext, Page } from '@playwright/test';
import { ac, journey } from '../support/ac';
import { SEED } from '../support/data';
import { expect, test } from '../support/fixtures';
import { createSharedRun } from '../support/run-cache';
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

interface PaymentRun {
  readonly recordedTx1: boolean;
  readonly firstStatus: number | undefined;
  readonly firstBody: string | undefined;
  readonly tx1RowsAfterFirst: readonly PaymentEntry[];
  readonly hadTx2AfterFirst: boolean;
  readonly isPaidAfterFirst: boolean | undefined;
  readonly afterFirstJson: string;
  readonly retryStatus: number;
  readonly retryBody: string;
  readonly tx1RowsAfterRetry: readonly PaymentEntry[];
  readonly detailsJsonAfterRetry: string;
  readonly tx1AmountAfterRetry: number | undefined;
  readonly hadTx2AfterRetry: boolean;
  readonly isPaidAfterRetry: boolean | undefined;
  readonly tranche1Json: string;
  readonly recordedTx2: boolean;
  readonly secondStatus: number | undefined;
  readonly secondBody: string | undefined;
  readonly details: readonly PaymentEntry[];
  readonly tranche1JsonAfterSecond: string;
  readonly t2: PaymentEntry | undefined;
  readonly tx2: string;
  readonly isPaid: boolean | undefined;
  readonly meId: string;
  readonly wrongTrancheStatus: number;
  readonly wrongTrancheBody: string;
  readonly detailsAfterWrong: readonly PaymentEntry[];
  readonly dashboardIsPaid: boolean | undefined;
  readonly adminIsPaid: boolean | undefined;
  readonly adminDetails: readonly PaymentEntry[];
  readonly talentCheckStatus: number;
  readonly talentIsPaid: boolean | undefined;
  readonly statsStatus: number;
  readonly totalWinnings: number;
  readonly wins: number;
}

const payment = createSharedRun<PaymentRun>('j13-payment');

async function collectPaymentRun(
  businessPage: Page,
  talentPage: Page,
  adminPage: Page,
): Promise<PaymentRun> {
  await ensureCurrentSponsor(businessPage, SEED.sponsorAlpha.name);
  await ensureCurrentSponsor(adminPage, SEED.sponsorAlpha.name);
  const me = (await (await businessPage.request.get('/api/user')).json()) as {
    readonly id: string;
  };
  const tx1 = SEED.devnetPayments.txTranche1;
  const tx2 = SEED.devnetPayments.txTranche2;
  const pay = businessPage.request;

  let winner = await paidProjectWinner(pay);
  let recordedTx1 = false;
  let firstStatus: number | undefined;
  let firstBody: string | undefined;
  if (!hasTx(winner, tx1)) {
    const first = await recordTranche(pay, 500, 1, tx1);
    recordedTx1 = true;
    firstStatus = first.status;
    firstBody = first.body;
  }

  winner = await paidProjectWinner(pay);
  const afterFirstJson = JSON.stringify(winner.paymentDetails);
  const tx1RowsAfterFirst = (winner.paymentDetails ?? []).filter(
    (entry) => entry.txId === tx1,
  );
  const hadTx2AfterFirst = hasTx(winner, tx2);
  const isPaidAfterFirst = winner.isPaid;

  const retry = await recordTranche(pay, 500, 1, tx1);
  winner = await paidProjectWinner(pay);
  const tx1RowsAfterRetry = (winner.paymentDetails ?? []).filter(
    (entry) => entry.txId === tx1,
  );
  const detailsJsonAfterRetry = JSON.stringify(winner.paymentDetails);
  const tx1AmountAfterRetry = (winner.paymentDetails ?? []).find(
    (entry) => entry.txId === tx1,
  )?.amount;
  const hadTx2AfterRetry = hasTx(winner, tx2);
  const isPaidAfterRetry = winner.isPaid;
  const tranche1Json = JSON.stringify(
    (winner.paymentDetails ?? []).find((entry) => entry.tranche === 1),
  );

  let recordedTx2 = false;
  let secondStatus: number | undefined;
  let secondBody: string | undefined;
  if (!hasTx(winner, tx2)) {
    const second = await recordTranche(pay, 300, 2, tx2);
    recordedTx2 = true;
    secondStatus = second.status;
    secondBody = second.body;
  }

  winner = await paidProjectWinner(pay);
  const details = winner.paymentDetails ?? [];
  const tranche1JsonAfterSecond = JSON.stringify(
    details.find((entry) => entry.tranche === 1),
  );
  const t2 = details.find((entry) => entry.tranche === 2);

  const wrongTranche = await recordTranche(
    pay,
    1,
    99,
    `qa-e2e-${Date.now().toString(36)}`,
  );
  const detailsAfterWrong = (await paidProjectWinner(pay)).paymentDetails ?? [];
  const dashboard = await paidProjectWinner(pay);
  const adminWinner = await paidProjectWinner(adminPage.request);
  const check = await talentPage.request.get(
    `/api/submission/check?listingId=${SEED.paidProject.id}`,
  );
  const talent = (await check.json()) as {
    readonly isPaid: boolean | undefined;
  };
  const stats = await talentPage.request.get('/api/user/stats');
  const earnings = (await stats.json()) as {
    readonly totalWinnings: number | undefined;
    readonly wins: number | undefined;
  };

  return {
    recordedTx1,
    firstStatus,
    firstBody,
    tx1RowsAfterFirst,
    hadTx2AfterFirst,
    isPaidAfterFirst,
    afterFirstJson,
    retryStatus: retry.status,
    retryBody: retry.body,
    tx1RowsAfterRetry,
    detailsJsonAfterRetry,
    tx1AmountAfterRetry,
    hadTx2AfterRetry,
    isPaidAfterRetry,
    tranche1Json,
    recordedTx2,
    secondStatus,
    secondBody,
    details,
    tranche1JsonAfterSecond,
    t2,
    tx2,
    isPaid: winner.isPaid,
    meId: me.id,
    wrongTrancheStatus: wrongTranche.status,
    wrongTrancheBody: wrongTranche.body,
    detailsAfterWrong,
    dashboardIsPaid: dashboard.isPaid,
    adminIsPaid: adminWinner.isPaid,
    adminDetails: adminWinner.paymentDetails ?? [],
    talentCheckStatus: check.status(),
    talentIsPaid: talent.isPaid,
    statsStatus: stats.status(),
    totalWinnings: earnings.totalWinnings ?? 0,
    wins: earnings.wins ?? 0,
  };
}

function assertPaymentRun(run: PaymentRun): void {
  if (run.recordedTx1) {
    expect(
      run.firstStatus,
      `tranche 1 ${run.firstStatus} ${run.firstBody}`,
    ).toBe(200);
  }
  expect(run.tx1RowsAfterFirst, 'TX1 entries after first record').toHaveLength(
    1,
  );
  expect(run.tx1RowsAfterFirst[0]?.amount).toBe(500);
  expect(run.tx1RowsAfterFirst[0]?.tranche).toBe(1);
  expect(run.tx1RowsAfterFirst[0]?.recordedBy).toBe(run.meId);
  expect(run.tx1RowsAfterFirst[0]?.recordedAt ?? '').toMatch(ISO_INSTANT);
  if (!run.hadTx2AfterFirst) {
    expect(run.isPaidAfterFirst).toBe(false);
  }

  expect(
    [200, 400],
    `same txId retry ${run.retryStatus} ${run.retryBody}`,
  ).toContain(run.retryStatus);
  expect(run.tx1RowsAfterRetry, 'TX1 entries after retry').toHaveLength(1);
  expect(run.detailsJsonAfterRetry).toBe(run.afterFirstJson);
  expect(run.tx1AmountAfterRetry).toBe(500);
  if (!run.hadTx2AfterRetry) {
    expect(run.isPaidAfterRetry).toBe(false);
  }

  if (run.recordedTx2) {
    expect(
      run.secondStatus,
      `tranche 2 ${run.secondStatus} ${run.secondBody}`,
    ).toBe(200);
  }

  expect(run.details, 'two tranche entries').toHaveLength(2);
  expect(run.tranche1JsonAfterSecond, 'tranche 1 unchanged').toBe(
    run.tranche1Json,
  );
  expect(run.t2?.txId).toBe(run.tx2);
  expect(run.t2?.amount).toBe(300);
  expect(run.t2?.recordedBy).toBe(run.meId);
  expect(run.t2?.recordedAt ?? '').toMatch(ISO_INSTANT);
  expect(run.isPaid).toBe(true);

  expect(run.wrongTrancheStatus, 'expected-tranche').toBe(400);
  expect(run.wrongTrancheBody.toLowerCase()).toMatch(/expected tranche/);
  expect(run.detailsAfterWrong, 'wrong tranche writes nothing').toHaveLength(2);

  expect(run.dashboardIsPaid, 'business dashboard').toBe(true);
  expect(run.adminIsPaid, 'admin view').toBe(true);
  expect(run.adminDetails).toHaveLength(2);

  expect(run.talentCheckStatus).toBe(200);
  expect(run.talentIsPaid, 'winner earnings isPaid').toBe(true);
  expect(run.statsStatus).toBe(200);
  expect(run.totalWinnings).toBeGreaterThanOrEqual(800);
  expect(run.wins).toBeGreaterThan(0);
}

test.describe('J13 payment recorded', { tag: ['@J13'] }, () => {
  test(`${journey(13)} a member records two tranches; a repeated txId stays one entry`, async ({
    businessPage,
    talentPage,
    adminPage,
  }) => {
    assertPaymentRun(
      await payment.requireAsync(() =>
        collectPaymentRun(businessPage, talentPage, adminPage),
      ),
    );
  });

  test(`${ac('#109/I109-7')} a member records two tranches; a repeated txId stays one entry`, async ({
    businessPage,
    talentPage,
    adminPage,
  }) => {
    assertPaymentRun(
      await payment.requireAsync(() =>
        collectPaymentRun(businessPage, talentPage, adminPage),
      ),
    );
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
