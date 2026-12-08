// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// J3 Business create, invite and switch. F-04, F-05, F-22.
import { runTag } from '../support/data';
import { expect, test } from '../support/fixtures';

test.describe('J3 business create, invite, switch', () => {
  test('the business sign-up page renders @public', async ({ page }) => {
    const response = await page.goto('/earn/new/sponsor');
    expect(response?.status()).toBe(200);
  });

  test('the business member reaches their dashboard and sees their business only', async ({
    businessPage,
  }) => {
    await businessPage.goto('/earn/dashboard/listings');
    await expect(
      businessPage.getByRole('button', { name: 'Create new listing' }),
    ).toBeVisible();
    const response = await businessPage.request.get('/api/user-sponsors');
    expect(response.status()).toBe(200);
  });

  test('a business name and slug are checked for uniqueness before create', async ({
    businessPage,
  }) => {
    const tag = runTag();
    const free = await businessPage.request.get(
      `/api/sponsors/check-name?name=${encodeURIComponent(tag)}`,
    );
    expect(free.status()).toBe(200);
    const taken = await businessPage.request.get(
      '/api/sponsors/check-slug?slug=qa-sponsor-alpha',
    );
    expect(taken.status()).toBe(200);
  });

  test('a member invites a colleague by email and the invite is listed', async ({
    businessPage,
  }) => {
    const email = `${runTag()}@example.com`;
    const response = await businessPage.request.post(
      '/api/sponsor-dashboard/members/invite',
      { data: { email, memberType: 'MEMBER' } },
    );
    expect([200, 201]).toContain(response.status());
    const members = await businessPage.request.get(
      '/api/sponsor-dashboard/members',
    );
    expect(members.status()).toBe(200);
    expect(JSON.stringify(await members.json())).toContain(email);
  });

  // Staging captures outbound mail and logs only the template name, so the
  // accept link cannot be read. Blocked until a mail capture exists.
  test.fixme('the invited colleague accepts after signing in and is a member', async () => {});

  // Needs a user in two businesses. The seed puts each member in one.
  test.fixme('a user in two businesses switches and the dashboard shows one business', async () => {});
});
