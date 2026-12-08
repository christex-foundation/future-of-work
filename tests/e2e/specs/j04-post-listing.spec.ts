// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// J4 Post a paid task and a job with the AI writer and a template.
// F-23, F-25, F-74.
import { runTag, SEED } from '../support/data';
import { expect, test } from '../support/fixtures';

test.describe('J4 post a listing', () => {
  test('the seeded templates are readable by a signed-in business', async ({
    businessPage,
  }) => {
    for (const type of ['bounty', 'project']) {
      const response = await businessPage.request.get(
        `/api/sponsor-dashboard/templates?type=${type}`,
      );
      expect(response.status(), type).toBe(200);
    }
  });

  test('templates are not readable without a session @public', async ({
    request,
  }) => {
    const response = await request.get(
      '/api/sponsor-dashboard/templates?type=bounty',
    );
    expect(response.status()).toBe(401);
    expect(await response.text()).not.toMatch(/prisma|invocation/i);
  });

  test('the AI writer drafts a description for one prompt', async ({
    businessPage,
  }) => {
    // One call only. The provider spend counts against the monthly cap.
    const response = await businessPage.request.post(
      '/api/sponsor-dashboard/ai-generate/description',
      {
        data: {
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
  });

  test('a member posts a paid task from the template and it goes live', async ({
    businessPage,
  }) => {
    const title = `${runTag()} paid task`;
    await businessPage.goto(
      `/earn/templates/listings/${SEED.bountyTemplate.slug}`,
    );
    await businessPage
      .getByRole('button', { name: /use (this )?template/i })
      .click();
    await expect(businessPage).toHaveURL(/\/earn\/dashboard\/new/);
    await businessPage.getByPlaceholder(/title/i).first().fill(title);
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
  });

  // The seed has only verified businesses. A pending business is needed to
  // see publishing blocked until an admin approves it (J17).
  test.fixme('a business that is not yet approved cannot publish', async () => {});
});
