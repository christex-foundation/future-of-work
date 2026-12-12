// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// J4 Post a paid task and a job with the AI writer and a template.
// F-23, F-25, F-74.
import { journey } from '../support/ac';
import { SEED } from '../support/data';
import { expect, test } from '../support/fixtures';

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

  test('a business that is not yet approved cannot publish', async () => {
    test.skip(
      true,
      'skipped: missing pending-business seed (every seeded business is verified)',
    );
  });
});
