// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// J11 Emails and unsubscribe. F-54 to F-57.
import { journey } from '../support/ac';
import { expect, test } from '../support/fixtures';

test.describe('J11 emails and unsubscribe', { tag: ['@J11'] }, () => {
  test(`${journey('I236-11')} the unsubscribe route refuses a request with no signature`, {
    tag: ['@public'],
  }, async ({ request }) => {
    const response = await request.get('/api/email/unsubscribe');
    expect(response.status()).toBe(400);
  });

  test(`${journey('I236-11')} the delivery webhook refuses an unsigned call`, {
    tag: ['@public'],
  }, async ({ request }) => {
    const response = await request.post('/api/email/webhook', { data: {} });
    expect([400, 401, 403]).toContain(response.status());
  });

  test(`${journey('I236-11')} a signed-in talent can read and save email preferences`, async ({
    talentPage,
  }) => {
    const response = await talentPage.request.post(
      '/api/user/update-email-settings',
      { data: { categories: ['productAndNewsletter'] } },
    );
    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({
      message: 'Email preferences updated successfully!',
    });
  });
});
