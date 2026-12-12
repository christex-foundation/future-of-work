// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// J4 Post a paid task and a job with the AI writer and a template.
// F-23, F-25, F-74.
import { journey } from '../support/ac';
import { runTag, SEED } from '../support/data';
import { expect, test } from '../support/fixtures';
import { ensureCurrentSponsor } from '../support/sponsor';

const PUBLIC_LIST =
  '/api/listings?context=all&tab=all&category=All&status=open&sortBy=Date&order=asc';

test.describe('J4 post a listing', { tag: ['@J4'] }, () => {
  test(`${journey(4)} the seeded templates are readable by a signed-in business`, async ({
    businessPage,
  }) => {
    for (const type of ['bounty', 'project'] as const) {
      const response = await businessPage.request.get(
        `/api/sponsor-dashboard/templates?type=${type}`,
      );
      expect(response.status(), type).toBe(200);
      const title =
        type === 'bounty'
          ? SEED.bountyTemplate.title
          : SEED.projectTemplate.title;
      expect(JSON.stringify(await response.json()), type).toContain(title);
    }
  });

  test(`${journey(4)} templates are not readable without a session`, {
    tag: ['@public'],
  }, async ({ request }) => {
    const response = await request.get(
      '/api/sponsor-dashboard/templates?type=bounty',
    );
    expect(response.status()).toBe(401);
    expect(await response.text()).not.toMatch(/prisma|invocation/i);
  });

  test(`${journey(4)} the AI writer drafts a description for one prompt`, async ({
    businessPage,
  }) => {
    const response = await businessPage.request.post(
      '/api/sponsor-dashboard/ai-generate/description',
      {
        data: {
          listingType: 'bounty',
          company: 'Synthetic QA company',
          messages: [
            {
              id: 'qa-1',
              role: 'user',
              parts: [
                {
                  type: 'text',
                  text: 'Write a short description for a synthetic QA paid task: build a small landing page.',
                },
              ],
            },
          ],
        },
      },
    );
    expect(response.status()).toBe(200);
    const payload = JSON.stringify(await response.json());
    expect(payload.length).toBeGreaterThan(20);
    expect(payload).not.toMatch(/prisma|internal server error/i);
  });

  test(`${journey(4)} a member applies a template from the listing builder`, async ({
    businessPage,
  }) => {
    await businessPage.goto('/earn/dashboard/new');
    const dialog = businessPage.getByRole('dialog');
    if (!(await dialog.isVisible().catch(() => false))) {
      await businessPage
        .getByRole('button', { name: 'Browse Templates' })
        .click();
    }
    await expect(dialog).toBeVisible();
    const card = dialog
      .locator('.overflow-hidden')
      .filter({ hasText: SEED.bountyTemplate.title });
    await expect(
      card.getByRole('button', { name: 'Use', exact: true }),
    ).toBeVisible();
    await card.getByRole('button', { name: 'Use', exact: true }).click();
    await expect(
      businessPage.getByPlaceholder('Write a Deep Dive on IBRL'),
    ).toHaveValue(SEED.bountyTemplate.title);
  });

  test(`${journey(4)} a member posts a paid task from a template; it is published, listed, and labelled Paid task`, async ({
    businessPage,
    request,
  }) => {
    await ensureCurrentSponsor(businessPage, SEED.sponsorAlpha.name);
    const title = `${runTag()} paid task`;
    await businessPage.goto('/earn/dashboard/new');
    const dialog = businessPage.getByRole('dialog');
    if (!(await dialog.isVisible().catch(() => false))) {
      await businessPage
        .getByRole('button', { name: 'Browse Templates' })
        .click();
    }
    await expect(dialog).toBeVisible();
    const card = dialog
      .locator('.overflow-hidden')
      .filter({ hasText: SEED.bountyTemplate.title });
    await card.getByRole('button', { name: 'Use', exact: true }).click();
    const titleField = businessPage.getByPlaceholder(
      'Write a Deep Dive on IBRL',
    );
    await expect(titleField).toHaveValue(SEED.bountyTemplate.title);
    await titleField.fill(title);
    await businessPage
      .getByRole('button', { name: 'Publish', exact: true })
      .click();
    const anyway = businessPage.getByRole('button', { name: 'Publish anyway' });
    if (await anyway.isVisible().catch(() => false)) {
      await anyway.click();
    }
    await expect(
      businessPage.getByRole('heading', {
        name: /your listing is live|verify your listing/i,
      }),
    ).toBeVisible();

    const listings = (await (
      await request.get(PUBLIC_LIST)
    ).json()) as ReadonlyArray<{
      title: string;
      slug: string;
    }>;
    const published = listings.find((item) => item.title === title);
    expect(
      published,
      'published listing in the public jobs list',
    ).toBeDefined();

    const search = await request.get(
      `/api/search/${encodeURIComponent(title)}`,
    );
    expect(search.status()).toBe(200);
    expect(JSON.stringify(await search.json())).toContain(title);

    const slug = published?.slug ?? '';
    await businessPage.goto(`/earn/listing/${slug}`);
    await expect(
      businessPage.getByText('Paid task', { exact: true }).first(),
    ).toBeVisible();
  });

  test(`${journey(4)} a missing required field shows a field message and publishes nothing`, async ({
    businessPage,
  }) => {
    await ensureCurrentSponsor(businessPage, SEED.sponsorAlpha.name);
    await businessPage.goto('/earn/dashboard/new');
    const dialog = businessPage.getByRole('dialog');
    if (!(await dialog.isVisible().catch(() => false))) {
      await businessPage
        .getByRole('button', { name: 'Browse Templates' })
        .click();
    }
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Start from Scratch' }).click();
    const titleField = businessPage.getByPlaceholder(
      'Write a Deep Dive on IBRL',
    );
    await titleField.fill('');
    await businessPage
      .getByRole('button', { name: 'Publish', exact: true })
      .click();
    const anyway = businessPage.getByRole('button', { name: 'Publish anyway' });
    if (await anyway.isVisible().catch(() => false)) {
      await anyway.click();
    }
    await expect(
      businessPage
        .locator('[data-slot="form-message"]')
        .filter({
          hasText: 'Required',
        })
        .first(),
    ).toBeVisible();
    await expect(businessPage).toHaveURL(/\/earn\/dashboard\/new/);
  });

  test(`${journey(4)} a talent user gets 403 on the create and publish routes`, async ({
    talentPage,
  }) => {
    const create = await talentPage.request.post(
      '/api/sponsor-dashboard/listing/draft',
      {
        data: {
          title: `${runTag()} talent cannot create`,
          type: 'bounty',
        },
      },
    );
    expect(create.status()).toBe(403);
    expect(await create.text()).toMatch(/current sponsor/i);
    const publish = await talentPage.request.post(
      `/api/sponsor-dashboard/listing/${SEED.draftBounty.id}/publish`,
      { data: { title: 'x' } },
    );
    expect(publish.status()).toBe(403);
    expect(await publish.text()).toMatch(/current sponsor/i);
  });

  test(`${journey(4)} the AI writer request body carries the task text and no member profile fields`, async ({
    businessPage,
  }) => {
    await ensureCurrentSponsor(businessPage, SEED.sponsorAlpha.name);
    const me = (await (await businessPage.request.get('/api/user')).json()) as {
      email?: string;
      firstName?: string;
      lastName?: string;
      username?: string;
      phone?: string;
    };
    const marker = runTag();
    const prompt = `${marker} ${'x'.repeat(130)}`;
    await businessPage.goto('/earn/dashboard/listings');
    await businessPage
      .getByRole('button', { name: 'Create new listing' })
      .click();
    await businessPage
      .getByRole('menuitem', { name: /Generate with AI/ })
      .click();
    await businessPage
      .getByRole('button', { name: /Get multiple submissions for your task/ })
      .click();
    await businessPage
      .getByPlaceholder('Briefly describe the scope of your task')
      .fill(prompt);
    const pending = businessPage.waitForRequest(
      (req) =>
        req.method() === 'POST' &&
        req.url().includes('/api/sponsor-dashboard/ai-generate/description'),
    );
    await businessPage
      .getByRole('button', { name: 'Generate Listing' })
      .click();
    const aiRequest = await pending;
    const raw = aiRequest.postData() ?? '';
    expect(raw).toContain(marker);
    for (const field of [
      me.email,
      me.firstName,
      me.lastName,
      me.username,
      me.phone,
    ]) {
      if (field !== undefined && field.length > 0) {
        expect(raw).not.toContain(field);
      }
    }
  });

  test('a business that is not yet approved cannot publish', async () => {
    test.skip(
      true,
      'skipped: missing pending-business seed (every seeded business is verified)',
    );
  });
});
