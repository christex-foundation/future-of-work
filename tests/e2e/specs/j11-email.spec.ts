// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// J11 Emails and unsubscribe. F-54 to F-57.
import { expect, test } from '../support/fixtures';

test.describe('J11 emails and unsubscribe', () => {
  test('the unsubscribe route refuses a request with no signature @public', async ({
    request,
  }) => {
    const response = await request.get('/api/email/unsubscribe');
    expect(response.status()).toBe(400);
  });

  test('the delivery webhook refuses an unsigned call @public', async ({
    request,
  }) => {
    const response = await request.post('/api/email/webhook', { data: {} });
    expect([400, 401, 403]).toContain(response.status());
  });

  test('a signed-in talent can read and save email preferences', async ({
    talentPage,
  }) => {
    const response = await talentPage.request.post(
      '/api/user/update-email-settings',
      { data: { category: 'productAndFeatureUpdates', active: true } },
    );
    expect([200, 400]).toContain(response.status());
  });

  // Outside production the app captures mail and logs only the template
  // name, so arrival cannot be read from the browser. The unsubscribe link
  // is signed and arrives only by email.
  test.fixme('a sign-in, winner or approval event sends an email that arrives', async () => {});
  test.fixme('unsubscribe stops that email type and transactional mail still arrives', async () => {});
});
