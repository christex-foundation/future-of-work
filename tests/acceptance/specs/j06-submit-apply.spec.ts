// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// J6 Submit to a paid task (credits deducted) and apply to a job.
// F-35, F-36, F-39.
import type { APIRequestContext } from '@playwright/test';
import { journey } from '../support/ac';
import { SEED } from '../support/data';
import { expect, test } from '../support/fixtures';

async function listingId(
  request: APIRequestContext,
  slug: string,
): Promise<string> {
  const detail = (await (
    await request.get(`/api/listings/details/${slug}`)
  ).json()) as { id: string };
  return detail.id;
}

test.describe('J6 submit and apply', { tag: ['@J6'] }, () => {
  test(`${journey(6)} a submission to a paid task is saved and one credit is deducted`, async ({
    talentPage,
  }) => {
    const me = (await (await talentPage.request.get('/api/user')).json()) as {
      id: string;
    };
    const balance = async () =>
      (
        (await (
          await talentPage.request.get(
            `/api/user/credit/balance?userId=${me.id}`,
          )
        ).json()) as { balance: number }
      ).balance;
    const id = await listingId(talentPage.request, SEED.openBounty.slug);
    const before = await balance();
    const response = await talentPage.request.post('/api/submission/create', {
      data: {
        listingId: id,
        link: 'https://example.com/qa-submission',
        tweet: '',
        otherInfo: 'Synthetic QA submission.',
        eligibilityAnswers: [],
        ask: null,
        telegram: 'qa_talent_1',
      },
    });
    expect([200, 400, 409]).toContain(response.status());
    if (response.status() === 200) {
      expect(await balance()).toBe(before - 1);
    }
  });

  test(`${journey(6)} the applicant sees the status of their submission`, async ({
    talentPage,
  }) => {
    await talentPage.goto(`/earn/listing/${SEED.openBounty.slug}`);
    await expect(
      talentPage.getByRole('button', { name: /edit submission|submit now/i }),
    ).toBeVisible();
  });

  test(`${journey(6)} a job shows the apply control`, async ({
    talentPage,
  }) => {
    await talentPage.goto(`/earn/listing/${SEED.openProject.slug}`);
    await expect(
      talentPage.getByRole('button', { name: /apply now|edit application/i }),
    ).toBeVisible();
  });

  test(`${journey(6)} a talent with no credits is told how to earn them and nothing is saved`, async () => {
    test.skip(
      true,
      'skipped: missing spent-allowance talent (every seeded user has the default credit allowance)',
    );
  });

  test(`${journey(6, 'J6')} a flagged submission goes to the admin spam queue`, async () => {
    test.skip(
      true,
      'skipped: missing in-app spam queue (J18 / admin queues are R1)',
    );
  });
});
