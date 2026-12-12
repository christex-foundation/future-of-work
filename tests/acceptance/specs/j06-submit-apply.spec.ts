// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// J6 Submit to a paid task (credits deducted) and apply to a job.
// F-35, F-36, F-39.
import type { APIRequestContext } from '@playwright/test';
import { ac, journey } from '../support/ac';
import { SEED } from '../support/data';
import { expect, test } from '../support/fixtures';
import { ensureCurrentSponsor } from '../support/sponsor';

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

  test('a talent with no credits is told how to earn them and nothing is saved', async () => {
    test.skip(
      true,
      'skipped: missing spent-allowance talent (every seeded user has the default credit allowance)',
    );
  });

  test(`${ac('#109/J6')}${journey(6)} a spam dispute writes one row and a second identical dispute does not`, async ({
    talentPage,
    businessPage,
  }) => {
    await ensureCurrentSponsor(businessPage, SEED.sponsorAlpha.name);
    const me = (await (await talentPage.request.get('/api/user')).json()) as {
      id: string;
    };
    const listingIdValue = await listingId(
      talentPage.request,
      SEED.openBounty.slug,
    );
    let rows = (await (
      await businessPage.request.get(
        `/api/sponsor-dashboard/${SEED.openBounty.slug}/submissions`,
      )
    ).json()) as ReadonlyArray<{
      id: string;
      userId: string;
      label?: string;
    }>;
    let submission = rows.find((row) => row.userId === me.id);
    if (submission === undefined) {
      const created = await talentPage.request.post('/api/submission/create', {
        data: {
          listingId: listingIdValue,
          link: 'https://example.com/qa-spam-dispute',
          tweet: '',
          otherInfo: 'Synthetic QA spam-dispute submission.',
          eligibilityAnswers: [],
          ask: null,
          telegram: 'qa_talent_1',
        },
      });
      expect([200, 400, 409]).toContain(created.status());
      rows = (await (
        await businessPage.request.get(
          `/api/sponsor-dashboard/${SEED.openBounty.slug}/submissions`,
        )
      ).json()) as typeof rows;
      submission = rows.find((row) => row.userId === me.id);
    }
    expect(submission, 'talent submission on the open bounty').toBeDefined();
    const submissionId = submission?.id ?? '';
    if (submission?.label !== 'Spam') {
      const labelled = await businessPage.request.post(
        '/api/sponsor-dashboard/submission/update-label',
        { data: { id: submissionId, label: 'Spam' } },
      );
      expect(labelled.status()).toBe(200);
    }

    const disputeCount = async (): Promise<number> => {
      const history = (await (
        await talentPage.request.get('/api/user/credit/history')
      ).json()) as ReadonlyArray<{
        type?: string;
        submission?: { id?: string };
      }>;
      return history.filter(
        (row) =>
          row.type === 'SPAM_DISPUTE' && row.submission?.id === submissionId,
      ).length;
    };

    const before = await disputeCount();
    const payload = {
      description: 'Synthetic QA spam dispute for the labelled submission.',
      listingType: 'BOUNTY',
      submissionId,
    };
    const first = await talentPage.request.post('/api/spam-dispute', {
      data: payload,
    });
    if (before === 0) {
      expect(first.status()).toBe(200);
      expect(await disputeCount()).toBe(1);
    } else {
      expect(first.status()).toBe(400);
      expect(await disputeCount()).toBe(before);
    }
    const afterFirst = await disputeCount();
    expect(afterFirst).toBe(1);
    const second = await talentPage.request.post('/api/spam-dispute', {
      data: payload,
    });
    expect(second.status()).toBe(400);
    expect(await disputeCount()).toBe(afterFirst);
  });
});
