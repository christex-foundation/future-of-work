// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// I109-5..8: payment recording own-business, append, retry, tx check.
import type { APIRequestContext } from '@playwright/test';
import { ac } from '../support/ac';
import { SEED } from '../support/data';
import { expect, test } from '../support/fixtures';

interface PaymentEntry {
  readonly txId: string;
  readonly amount: number;
  readonly tranche: number;
}

interface SubmissionRow {
  readonly id: string;
  readonly isWinner: boolean;
  readonly isPaid: boolean;
  readonly paymentDetails: readonly PaymentEntry[] | null;
}

const ADD_PAYMENT = '/api/sponsor-dashboard/submission/add-payment';
const EXTERNAL_PAYMENT =
  '/api/sponsor-dashboard/listings/verify-external-payment';

function snapshot(rows: readonly SubmissionRow[]): string {
  return JSON.stringify(
    rows.map((row) => ({
      id: row.id,
      isPaid: row.isPaid,
      paymentDetails: row.paymentDetails,
    })),
  );
}

async function submissions(
  request: APIRequestContext,
  slug: string,
): Promise<readonly SubmissionRow[]> {
  const response = await request.get(
    `/api/sponsor-dashboard/${slug}/submissions`,
  );
  expect(response.status(), slug).toBe(200);
  return (await response.json()) as SubmissionRow[];
}

function paymentBody(
  id: string,
  tranche: number,
  txId: string,
): {
  readonly id: string;
  readonly paymentDetails: readonly [
    {
      readonly txId: string;
      readonly amount: number;
      readonly tranche: number;
    },
  ];
} {
  return {
    id,
    paymentDetails: [{ txId, amount: 1, tranche }],
  };
}

test.describe('I109 payment recording', { tag: ['@J13'] }, () => {
  test(`${ac('#109/I109-5')} add-payment and external-payment are 403 for another business, a talent and an agent`, async ({
    businessPage,
    talentPage,
    request,
  }) => {
    const created = await talentPage.request.post('/api/submission/create', {
      data: {
        listingId: SEED.betaBounty.id,
        link: 'https://example.com/qa-beta-submission',
        tweet: '',
        otherInfo: 'Synthetic QA beta listing submission.',
        eligibilityAnswers: [],
        ask: null,
        telegram: 'qa_talent_1',
      },
    });
    expect([200, 403, 409], 'beta submit').toContain(created.status());
    test.skip(
      created.status() !== 200,
      'blocked: missing a submission on qa-open-bounty-beta (#109)',
    );
    const betaId = ((await created.json()) as { id: string }).id;

    const rows = await submissions(
      businessPage.request,
      SEED.winnersBounty.slug,
    );
    const winner = rows.find((row) => row.isWinner);
    expect(winner).toBeDefined();
    const before = snapshot(rows);
    const txId = `qa-e2e-${Date.now().toString(36)}`;
    const body = paymentBody(winner?.id ?? '', 1, txId);
    const external = {
      listingId: SEED.winnersBounty.id,
      paymentLinks: [
        {
          submissionId: winner?.id,
          txId,
          link: `https://example.com/tx/${txId}`,
          isVerified: false,
        },
      ],
    };

    const otherBusiness = await businessPage.request.post(ADD_PAYMENT, {
      data: paymentBody(betaId, 1, txId),
    });
    expect(otherBusiness.status(), 'other business add-payment').toBe(403);

    const talentAdd = await talentPage.request.post(ADD_PAYMENT, {
      data: body,
    });
    expect(talentAdd.status(), 'talent add-payment').toBe(403);
    const talentExt = await talentPage.request.post(EXTERNAL_PAYMENT, {
      data: external,
    });
    expect(talentExt.status(), 'talent external-payment').toBe(403);

    const registered = await request.post('/api/agents', {
      data: { name: `QA Payment Agent ${Date.now().toString(36)}` },
    });
    expect(registered.status()).toBe(201);
    const agent = (await registered.json()) as { apiKey: string };
    const agentHeaders = { Authorization: `Bearer ${agent.apiKey}` };
    const agentAdd = await request.post(ADD_PAYMENT, {
      data: body,
      headers: agentHeaders,
    });
    expect([401, 403], 'agent add-payment').toContain(agentAdd.status());
    const agentExt = await request.post(EXTERNAL_PAYMENT, {
      data: external,
      headers: agentHeaders,
    });
    expect([401, 403], 'agent external-payment').toContain(agentExt.status());

    const otherExt = await businessPage.request.post(EXTERNAL_PAYMENT, {
      data: {
        listingId: SEED.betaBounty.id,
        paymentLinks: [
          {
            submissionId: betaId,
            txId,
            link: `https://example.com/tx/${txId}`,
            isVerified: false,
          },
        ],
      },
    });
    expect(otherExt.status(), 'other business external-payment').toBe(403);

    const after = snapshot(
      await submissions(businessPage.request, SEED.winnersBounty.slug),
    );
    expect(after, 'winner listing unchanged').toBe(before);
  });

  test(`${ac('#109/I109-6')} a paid task accepts only tranche 1 and a wrong tranche writes nothing`, async ({
    businessPage,
  }) => {
    const rows = await submissions(
      businessPage.request,
      SEED.winnersBounty.slug,
    );
    const winner = rows.find((row) => row.isWinner);
    expect(winner).toBeDefined();
    const before = snapshot(rows);
    const response = await businessPage.request.post(ADD_PAYMENT, {
      data: paymentBody(
        winner?.id ?? '',
        2,
        `qa-e2e-${Date.now().toString(36)}`,
      ),
    });
    expect(response.status()).toBe(400);
    const body = await response.text();
    expect(body.toLowerCase()).toMatch(/tranche|bounties only support/);
    const after = snapshot(
      await submissions(businessPage.request, SEED.winnersBounty.slug),
    );
    expect(after).toBe(before);
  });

  test(`${ac('#109/I109-7')} recording the same payment twice leaves one entry`, async () => {
    test.skip(
      true,
      'blocked: missing a valid test-network transaction id (#109)',
    );
  });

  test(`${ac('#109/I109-8')} an unknown transaction id is 400 and the submission stays unpaid`, async ({
    businessPage,
  }) => {
    const rows = await submissions(
      businessPage.request,
      SEED.winnersBounty.slug,
    );
    const winner = rows.find((row) => row.isWinner);
    expect(winner).toBeDefined();
    const before = snapshot(rows);
    const response = await businessPage.request.post(ADD_PAYMENT, {
      data: paymentBody(
        winner?.id ?? '',
        1,
        '1111111111111111111111111111111111111111111111111111111111111111',
      ),
    });
    expect(response.status()).toBe(400);
    const body = await response.text();
    expect(body.toLowerCase()).toMatch(/transaction|validat/);
    const after = await submissions(
      businessPage.request,
      SEED.winnersBounty.slug,
    );
    expect(snapshot(after)).toBe(before);
    const paid = after.find((row) => row.id === winner?.id);
    expect(paid?.isPaid ?? false).toBe(Boolean(winner?.isPaid));
  });
});
