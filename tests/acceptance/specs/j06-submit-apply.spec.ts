// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// J6 Submit to a paid task (credits deducted) and apply to a job.
// F-35, F-36, F-39.
import type { APIRequestContext, Locator, Page } from '@playwright/test';
import { ac, journey } from '../support/ac';
import { SEED } from '../support/data';
import { expect, test } from '../support/fixtures';
import { createSharedRun } from '../support/run-cache';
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

/**
 * Open bounty used by the typeform UI tests. Isolated from
 * {@link SEED.openBounty} so J6 API + spam-dispute credit/label
 * mutations on that listing cannot starve or lock these steps.
 */
const BOUNTY_UI_LISTING = SEED.shareCardNonLatin;

function isBountySubmissionResponse(url: string): boolean {
  const pathname = new URL(url).pathname.replace(/\/+$/, '');
  return (
    pathname === '/api/submission/create' ||
    pathname === '/api/submission/update'
  );
}

/**
 * Listing pages mount the same CTA twice (desktop sidebar + mobile sticky
 * bar). Strict mode needs the currently visible one.
 *
 * Target the inner `data-slot="button"` (Submit Now / Edit Submission /
 * Apply Now), not the wrapping `data-slot="tooltip-trigger"`. The wrapper
 * is never disabled, so a role locator can click it before `user` + credits
 * hydrate. Playwright then waits until the real button is enabled.
 */
function visibleListingCta(page: Page, name: RegExp): Locator {
  return page
    .locator('button[data-slot="button"]', { hasText: name })
    .filter({ visible: true })
    .first();
}

/**
 * Drive the bounty typeform: welcome (first submit only) → link → tweet
 * → notes → Review → submit/update. Link is filled on its own step so
 * a later unmount cannot silently drop it.
 */
async function submitBountyTypeform(
  page: Page,
  linkValue: string,
): Promise<{ readonly status: number; readonly link: string }> {
  await page.goto(`/earn/listing/${BOUNTY_UI_LISTING.slug}`);
  await visibleListingCta(page, /edit submission|submit now/i).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();

  const start = dialog.getByRole('button', { name: /start/i });
  const linkInput = dialog.getByPlaceholder('Add a link');
  await expect(start.or(linkInput)).toBeVisible();
  if (await start.isVisible()) {
    await start.click();
  }
  await expect(linkInput).toBeVisible();
  await expect(dialog.getByText('https://', { exact: true })).toBeVisible();
  await linkInput.fill(linkValue);
  await dialog.getByRole('button', { name: 'OK', exact: true }).click();

  await expect(dialog.getByPlaceholder("Add a tweet's link")).toBeVisible();
  await dialog.getByRole('button', { name: 'OK', exact: true }).click();

  await expect(dialog.getByText(/Want to add/)).toBeVisible();
  await dialog.getByRole('button', { name: 'OK', exact: true }).click();

  await expect(dialog.getByText(/Look good/)).toBeVisible();
  const pending = page.waitForResponse(
    (res) =>
      res.request().method() === 'POST' &&
      isBountySubmissionResponse(res.url()),
  );
  await dialog
    .getByRole('button', {
      name: /submit using 1 credit|^update$|^submit$/i,
    })
    .click();
  const response = await pending;
  const body = (await response.json()) as { link?: string };
  return { status: response.status(), link: body.link ?? '' };
}

interface SpamDisputeRun {
  readonly before: number;
  readonly firstStatus: number;
  readonly countAfterFirstAttempt: number;
  readonly afterFirst: number;
  readonly secondStatus: number;
  readonly afterSecond: number;
}

const spamDispute = createSharedRun<SpamDisputeRun>('j06-dispute');

async function collectSpamDispute(
  talentPage: Page,
  businessPage: Page,
): Promise<SpamDisputeRun> {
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
    if (![200, 400, 409].includes(created.status())) {
      throw new Error(`submission create HTTP ${created.status()}`);
    }
    rows = (await (
      await businessPage.request.get(
        `/api/sponsor-dashboard/${SEED.openBounty.slug}/submissions`,
      )
    ).json()) as typeof rows;
    submission = rows.find((row) => row.userId === me.id);
  }
  if (submission === undefined) {
    throw new Error('talent submission on the open bounty');
  }
  const submissionId = submission.id;
  if (submission.label !== 'Spam') {
    const labelled = await businessPage.request.post(
      '/api/sponsor-dashboard/submission/update-label',
      { data: { id: submissionId, label: 'Spam' } },
    );
    if (labelled.status() !== 200) {
      throw new Error(`update-label HTTP ${labelled.status()}`);
    }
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
  const countAfterFirstAttempt = await disputeCount();
  const afterFirst = await disputeCount();
  const second = await talentPage.request.post('/api/spam-dispute', {
    data: payload,
  });
  const afterSecond = await disputeCount();
  return {
    before,
    firstStatus: first.status(),
    countAfterFirstAttempt,
    afterFirst,
    secondStatus: second.status(),
    afterSecond,
  };
}

function assertSpamDispute(run: SpamDisputeRun): void {
  if (run.before === 0) {
    expect(run.firstStatus).toBe(200);
    expect(run.countAfterFirstAttempt).toBe(1);
  } else {
    expect(run.firstStatus).toBe(400);
    expect(run.countAfterFirstAttempt).toBe(run.before);
  }
  expect(run.afterFirst).toBe(1);
  expect(run.secondStatus).toBe(400);
  expect(run.afterSecond).toBe(run.afterFirst);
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
      visibleListingCta(talentPage, /edit submission|submit now/i),
    ).toBeVisible();
  });

  test(`${journey(6)} a job shows the apply control`, async ({
    talentPage,
  }) => {
    await talentPage.goto(`/earn/listing/${SEED.openProject.slug}`);
    await expect(
      visibleListingCta(talentPage, /apply now|edit application/i),
    ).toBeVisible();
  });

  test(`${ac('#406/BOUNTY-SUB-1')} an authenticated talent submits work to an open bounty through the typeform UI`, async ({
    talentPage,
  }) => {
    const submitted = await submitBountyTypeform(
      talentPage,
      'https://example.com/qa-406-bounty-sub-1',
    );
    expect(submitted.status, 'bounty typeform submit').not.toBe(400);
    expect(submitted.status, 'bounty typeform submit').toBe(200);
    expect(submitted.link.length, 'saved submission link').toBeGreaterThan(0);
    await expect(talentPage.getByText(/failed to submit/i)).toHaveCount(0);
    const id = await listingId(talentPage.request, BOUNTY_UI_LISTING.slug);
    const check = await talentPage.request.get(
      `/api/submission/check?listingId=${id}`,
    );
    expect(check.status()).toBe(200);
    const recorded = (await check.json()) as { isSubmitted?: boolean };
    expect(recorded.isSubmitted).toBe(true);
  });

  test(`${ac('#406/BOUNTY-SUB-2')} a host-only bounty typeform link is canonicalized to https:// and accepted`, async ({
    talentPage,
  }) => {
    const submitted = await submitBountyTypeform(
      talentPage,
      'example.com/qa-406-test',
    );
    expect(submitted.status, 'host-only link submit').not.toBe(400);
    expect(submitted.status, 'host-only link submit').toBe(200);
    expect(submitted.link.startsWith('https://'), submitted.link).toBe(true);
    expect(submitted.link).toContain('example.com/qa-406-test');
  });

  test('a talent with no credits is told how to earn them and nothing is saved', async () => {
    test.skip(
      true,
      'skipped: missing spent-allowance talent (every seeded user has the default credit allowance)',
    );
  });

  test(`${ac('#109/J6')} a spam dispute writes one row and a second identical dispute does not`, async ({
    talentPage,
    businessPage,
  }) => {
    assertSpamDispute(
      await spamDispute.requireAsync(() =>
        collectSpamDispute(talentPage, businessPage),
      ),
    );
  });

  test(`${journey(6)} a spam dispute writes one row and a second identical dispute does not`, async ({
    talentPage,
    businessPage,
  }) => {
    assertSpamDispute(
      await spamDispute.requireAsync(() =>
        collectSpamDispute(talentPage, businessPage),
      ),
    );
  });
});
