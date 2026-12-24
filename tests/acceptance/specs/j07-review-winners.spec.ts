// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// J7 Review, winners, announce and CSV. F-41 to F-44.
import type { APIRequestContext } from '@playwright/test';
import { journey } from '../support/ac';
import { getCapturedMail, mailCaptureSecret } from '../support/captured-mail';
import {
  csvHeaderMatchesAllowedFields,
  parseCsvHeaderCells,
} from '../support/csv-export-fields';
import { SEED } from '../support/data';
import { expect, test } from '../support/fixtures';
import { ensureCurrentSponsor } from '../support/sponsor';

interface ListingDetail {
  readonly id: string;
  readonly isWinnersAnnounced?: boolean;
}

interface PublicSubmission {
  readonly id: string;
  readonly isWinner?: boolean;
  readonly winnerPosition?: number | null;
  readonly user?: { readonly username?: string };
}

async function fetchExportCsv(
  request: APIRequestContext,
  listingId: string,
): Promise<string> {
  const response = await request.get(
    `/api/sponsor-dashboard/submission/export?listingId=${listingId}`,
  );
  expect(response.status()).toBe(200);
  const raw = await response.text();
  try {
    const parsed = JSON.parse(raw) as { url?: string };
    if (typeof parsed.url === 'string' && parsed.url.length > 0) {
      const file = await request.get(parsed.url);
      expect(file.status()).toBe(200);
      return file.text();
    }
  } catch {
    // Some environments still return the CSV body.
  }
  return raw;
}

interface CapturedMessage {
  readonly id: string;
  readonly template: string;
  readonly subject: string;
  readonly body: string;
}

/**
 * Inline capture stores `subject` as `{template} {listingId}` and `body`
 * as `type=…\nid={listingId}`. Filter by listing id so this run does not
 * depend on older winner mail still sitting in the latest-20 window.
 */
function isListingWinnerMail(
  message: CapturedMessage,
  listingId: string,
): boolean {
  if (
    message.template !== 'nonSTWinners' &&
    message.template !== 'announceWinners'
  ) {
    return false;
  }
  return (
    message.subject.includes(listingId) || message.body.includes(listingId)
  );
}

/** Winner-template messages for one listing. `undefined` when capture is off. */
async function listingWinnerMails(
  request: APIRequestContext,
  to: string,
  listingId: string,
): Promise<readonly CapturedMessage[] | undefined> {
  if (mailCaptureSecret().length === 0) {
    return undefined;
  }
  const captured = await getCapturedMail(request, to);
  if (captured.status() !== 200) {
    return undefined;
  }
  const payload = (await captured.json()) as {
    messages: ReadonlyArray<CapturedMessage>;
  };
  return payload.messages.filter((message) =>
    isListingWinnerMail(message, listingId),
  );
}

function newMailIds(
  before: ReadonlyArray<CapturedMessage>,
  after: ReadonlyArray<CapturedMessage>,
): readonly string[] {
  const seen = new Set(before.map((message) => message.id));
  return after.map((message) => message.id).filter((id) => !seen.has(id));
}

test.describe('J7 review and export', { tag: ['@J7'] }, () => {
  test(`${journey(7)} the business opens the submissions of its listing`, async ({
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

  test(`${journey(7)} the CSV export returns only fields the business may see`, async ({
    businessPage,
  }) => {
    await ensureCurrentSponsor(businessPage, SEED.sponsorAlpha.name);
    const csv = await fetchExportCsv(
      businessPage.request,
      SEED.winnersBounty.id,
    );
    const headerLine = csv.split(/\r?\n/)[0] ?? '';
    const cells = parseCsvHeaderCells(headerLine);
    expect(csvHeaderMatchesAllowedFields(cells)).toBe(true);
    expect(headerLine.toLowerCase()).not.toMatch(
      /password|token|privy|wallet.?secret|nin\b/,
    );
    expect(csv).toContain(SEED.talentUsernames[0]);
    expect(csv).not.toContain(SEED.betaBounty.slug);
  });

  test(`${journey(7)} another business cannot read these submissions`, async ({
    talentPage,
  }) => {
    const response = await talentPage.request.get(
      `/api/sponsor-dashboard/${SEED.winnersBounty.slug}/submissions`,
    );
    expect([401, 403, 404]).toContain(response.status());
  });

  test(`${journey(7)} a talent user cannot pick winners, announce, or export`, async ({
    talentPage,
  }) => {
    const pick = await talentPage.request.post(
      '/api/sponsor-dashboard/submission/toggle-winner',
      {
        data: {
          submissions: [
            {
              id: SEED.pendingTalent1SubmissionId,
              isWinner: true,
              winnerPosition: 1,
            },
          ],
        },
      },
    );
    expect(pick.status()).toBe(403);
    const announce = await talentPage.request.post(
      `/api/sponsor-dashboard/listing/${SEED.winnersPending.id}/announce`,
    );
    expect(announce.status()).toBe(403);
    const exported = await talentPage.request.get(
      `/api/sponsor-dashboard/submission/export?listingId=${SEED.winnersPending.id}`,
    );
    expect(exported.status()).toBe(403);
  });

  test(`${journey(7)} the business picks winners on a closed paid task and announces`, async ({
    businessPage,
    talentPage,
  }) => {
    await ensureCurrentSponsor(businessPage, SEED.sponsorAlpha.name);
    const detailResponse = await businessPage.request.get(
      `/api/listings/details/${SEED.winnersPending.slug}`,
    );
    expect(
      detailResponse.status(),
      'qa-winners-pending must exist (seed PR #349)',
    ).toBe(200);
    const detail = (await detailResponse.json()) as ListingDetail;
    expect(detail.id).toBe(SEED.winnersPending.id);

    const listingId = SEED.winnersPending.id;
    const talent1Mail =
      (process.env.PRIVY_TEST_TALENT_EMAIL ?? '').trim().toLowerCase() ||
      'qa-talent-1@example.com';
    const talent2Mail = 'qa-talent-2@example.com';
    const mailBefore1 = await listingWinnerMails(
      businessPage.request,
      talent1Mail,
      listingId,
    );
    const mailBefore2 = await listingWinnerMails(
      businessPage.request,
      talent2Mail,
      listingId,
    );

    // Announce is one-shot on this seed fixture. A later run still asserts
    // public results and that a second announce sends no new listing mail.
    const announcedThisRun = detail.isWinnersAnnounced !== true;
    if (announcedThisRun) {
      const pick = await businessPage.request.post(
        '/api/sponsor-dashboard/submission/toggle-winner',
        {
          data: {
            submissions: [
              {
                id: SEED.pendingTalent1SubmissionId,
                isWinner: true,
                winnerPosition: 1,
              },
              {
                id: SEED.pendingTalent2SubmissionId,
                isWinner: true,
                winnerPosition: 2,
              },
            ],
          },
        },
      );
      expect(pick.status()).toBe(200);
      const announce = await businessPage.request.post(
        `/api/sponsor-dashboard/listing/${SEED.winnersPending.id}/announce`,
      );
      expect(announce.status()).toBe(200);
    }

    const announced = (await (
      await businessPage.request.get(
        `/api/listings/details/${SEED.winnersPending.slug}`,
      )
    ).json()) as ListingDetail;
    expect(announced.isWinnersAnnounced).toBe(true);

    const publicResults = (await (
      await talentPage.request.get(
        `/api/listings/submissions/${SEED.winnersPending.slug}`,
      )
    ).json()) as { submission: PublicSubmission[] };
    const winners = publicResults.submission
      .filter((row) => row.isWinner === true)
      .sort(
        (a, b) =>
          Number(a.winnerPosition ?? 99) - Number(b.winnerPosition ?? 99),
      );
    expect(winners.map((row) => row.id)).toEqual([
      SEED.pendingTalent1SubmissionId,
      SEED.pendingTalent2SubmissionId,
    ]);
    expect(winners.map((row) => row.user?.username)).toEqual([
      SEED.talentUsernames[0],
      SEED.talentUsernames[1],
    ]);

    await talentPage.goto(`/earn/listing/${SEED.winnersPending.slug}`);
    await expect(talentPage.getByText(SEED.talentUsernames[0])).toBeVisible();
    await expect(talentPage.getByText(SEED.talentUsernames[1])).toBeVisible();

    if (
      announcedThisRun &&
      mailBefore1 !== undefined &&
      mailBefore2 !== undefined
    ) {
      await expect
        .poll(
          async () => {
            const talent1Mails = await listingWinnerMails(
              businessPage.request,
              talent1Mail,
              listingId,
            );
            const talent2Mails = await listingWinnerMails(
              businessPage.request,
              talent2Mail,
              listingId,
            );
            if (talent1Mails === undefined || talent2Mails === undefined) {
              return [-1, -1] as const;
            }
            return [
              newMailIds(mailBefore1, talent1Mails).length,
              newMailIds(mailBefore2, talent2Mails).length,
            ] as const;
          },
          { timeout: 30_000 },
        )
        .toEqual([1, 1]);
    }

    const mailAfterAnnounce1 =
      mailBefore1 === undefined
        ? undefined
        : await listingWinnerMails(
            businessPage.request,
            talent1Mail,
            listingId,
          );

    const again = await businessPage.request.post(
      `/api/sponsor-dashboard/listing/${SEED.winnersPending.id}/announce`,
    );
    expect([400, 409]).toContain(again.status());
    if (mailAfterAnnounce1 !== undefined) {
      const afterAgain =
        (await listingWinnerMails(
          businessPage.request,
          talent1Mail,
          listingId,
        )) ?? mailAfterAnnounce1;
      expect(newMailIds(mailAfterAnnounce1, afterAgain)).toEqual([]);
    }
  });
});
