// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// J3 Business create, invite and switch. F-04, F-05, F-22.
import { journey } from '../support/ac';
import { runTag, SEED } from '../support/data';
import { expect, test } from '../support/fixtures';

test.describe('J3 business create, invite, switch', { tag: ['@J3'] }, () => {
  test(`${journey(3, 'I236-11')} the business sign-up page renders`, {
    tag: ['@public'],
  }, async ({ page }) => {
    const response = await page.goto('/earn/new/sponsor');
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading').first()).toBeVisible();
    await expect(
      page.locator('form, input, [role="form"]').first(),
    ).toBeVisible();
  });

  test(`${journey(3, 'I236-11')} the business member reaches their dashboard and sees their business only`, async ({
    businessPage,
  }) => {
    await businessPage.goto('/earn/dashboard/listings');
    await expect(
      businessPage.getByRole('button', { name: 'Create new listing' }),
    ).toBeVisible();
    const response = await businessPage.request.get('/api/user-sponsors');
    expect(response.status()).toBe(200);
    const payload = JSON.stringify(await response.json());
    expect(payload).toContain(SEED.sponsorAlpha.name);
    expect(payload).not.toContain(SEED.sponsorBeta.name);
  });

  test(`${journey(3, 'I236-11')} a business name and slug are checked for uniqueness before create`, async ({
    businessPage,
  }) => {
    const tag = runTag();
    const free = await businessPage.request.get(
      `/api/sponsors/check-name?name=${encodeURIComponent(tag)}`,
    );
    expect(free.status()).toBe(200);
    expect(await free.json()).toMatchObject({ available: true });
    const taken = await businessPage.request.get(
      `/api/sponsors/check-slug?slug=${SEED.sponsorAlpha.slug}`,
    );
    expect(taken.status()).toBe(200);
    expect(await taken.json()).toMatchObject({ available: false });
  });

  test(`${journey(3, 'I236-11')} a member invites a colleague by email and the invite is listed`, async ({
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

  test(`${journey(3, 'I236-11')} the invited colleague accepts after signing in and is a member`, async () => {
    test.skip(
      true,
      'skipped: missing captured-mail read route (invite accept link is only in mail)',
    );
  });

  test(`${journey(3, 'I236-11')} a user in two businesses switches and the dashboard shows one business`, async () => {
    test.skip(
      true,
      'skipped: missing dual-business seed member (each seeded user is in one business)',
    );
  });
});
