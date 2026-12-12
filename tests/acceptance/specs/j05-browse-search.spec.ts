// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// J5 Browse, filter, search, bookmark, comment, reply and pin.
// F-26, F-27, F-28, F-61, F-67.
import { journey } from '../support/ac';
import { runTag, SEED } from '../support/data';
import { expect, test } from '../support/fixtures';

interface Listing {
  id: string;
  title: string;
  slug: string;
  type: string;
}

const LIST =
  '/api/listings?context=all&tab=all&category=All&status=open&sortBy=Date&order=asc';

test.describe('J5 browse and search', { tag: ['@J5'] }, () => {
  test(`${journey(5)} the board lists the seeded open listings and not the draft`, {
    tag: ['@public'],
  }, async ({ request }) => {
    const listings = (await (await request.get(LIST)).json()) as Listing[];
    const titles = listings.map((item) => item.title);
    expect(titles).toContain(SEED.openBounty.title);
    expect(titles).toContain(SEED.openProject.title);
    expect(titles).not.toContain(SEED.draftBounty.title);
  });

  test(`${journey(5)} filtering by type shows only that type`, {
    tag: ['@public'],
  }, async ({ request }) => {
    const bounties = (await (
      await request.get(
        '/api/listings?context=all&tab=bounties&category=All&status=open&sortBy=Date&order=asc',
      )
    ).json()) as Listing[];
    expect(bounties.length).toBeGreaterThan(0);
    expect(bounties.every((item) => item.type === 'bounty')).toBe(true);
  });

  test(`${journey(5)} search finds a seeded listing by name`, {
    tag: ['@public'],
  }, async ({ request }) => {
    const response = await request.get('/api/search/QA%20open');
    expect(response.status()).toBe(200);
    expect(JSON.stringify(await response.json())).toContain(
      SEED.openBounty.title,
    );
  });

  test(`${journey(5)} the board page shows a seeded listing and opens it`, {
    tag: ['@public'],
  }, async ({ page }) => {
    await page.goto('/earn/all');
    await page
      .getByRole('link', { name: SEED.openBounty.title })
      .first()
      .click();
    await expect(page).toHaveURL(new RegExp(SEED.openBounty.slug));
    await expect(
      page.getByRole('heading', { level: 1, name: SEED.openBounty.title }),
    ).toBeVisible();
  });

  test(`${journey(5)} a talent bookmarks a listing and it shows on reload, then comments`, async ({
    talentPage,
  }) => {
    const detail = (await (
      await talentPage.request.get(
        `/api/listings/details/${SEED.openBounty.slug}`,
      )
    ).json()) as { id: string };
    const toggled = await talentPage.request.post(
      '/api/listings/bookmark/toggle',
      { data: { listingId: detail.id } },
    );
    expect(toggled.status()).toBe(200);
    await talentPage.goto('/earn/bookmarks');
    await expect(talentPage.getByText(SEED.openBounty.title)).toBeVisible();
    await talentPage.request.post('/api/listings/bookmark/toggle', {
      data: { listingId: detail.id },
    });

    const comment = await talentPage.request.post('/api/comment/create', {
      data: {
        message: 'Synthetic QA comment from the e2e run.',
        refType: 'BOUNTY',
        refId: detail.id,
      },
    });
    expect(comment.status()).toBe(200);
  });

  test(`${journey(5)} the listing contact replies to a comment and pins the parent`, async ({
    businessPage,
    talentPage,
  }) => {
    const tag = runTag();
    const parentMessage = `${tag} parent comment`;
    const replyMessage = `${tag} reply`;
    const detail = (await (
      await businessPage.request.get(
        `/api/listings/details/${SEED.openBounty.slug}`,
      )
    ).json()) as { id: string };
    const parent = (await (
      await businessPage.request.post('/api/comment/create', {
        data: {
          message: parentMessage,
          refType: 'BOUNTY',
          refId: detail.id,
        },
      })
    ).json()) as { id: string };
    expect(parent.id).toBeDefined();
    const reply = await businessPage.request.post('/api/comment/create', {
      data: {
        message: replyMessage,
        refType: 'BOUNTY',
        refId: detail.id,
        replyToId: parent.id,
      },
    });
    expect(reply.status()).toBe(200);
    const talentPin = await talentPage.request.post(
      `/api/comment/${parent.id}/pin`,
      { data: { isPinned: true } },
    );
    expect(talentPin.status()).toBe(403);
    const pinned = await businessPage.request.post(
      `/api/comment/${parent.id}/pin`,
      { data: { isPinned: true } },
    );
    expect(pinned.status()).toBe(200);
    await businessPage.goto(`/earn/listing/${SEED.openBounty.slug}`);
    await businessPage.reload();
    await expect(businessPage.getByText(parentMessage)).toBeVisible();
    const parentComment = businessPage
      .locator('div.flex.w-full.items-start.gap-3')
      .filter({
        has: businessPage.getByText(parentMessage, { exact: true }),
      });
    await expect(
      parentComment
        .locator('p')
        .filter({ hasText: 'Pinned' })
        .filter({ visible: true }),
    ).toBeVisible();
    await parentComment.getByRole('button', { name: '1 Reply' }).click();
    await expect(businessPage.getByText(replyMessage)).toBeVisible();
  });
});
