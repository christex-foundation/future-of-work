// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// J11 Emails and unsubscribe. F-54 to F-57.
import { ac, journey } from '../support/ac';
import { expect, test } from '../support/fixtures';

const WEBHOOK = '/api/email/webhook';

/**
 * A payload that would write ResendLogs and, for complained, delete email
 * settings — if verify succeeded. I242-19 requires 401 and no processing.
 * docs/spec.md §21.3 is the SMS webhook and does not say 403 for this route.
 */
const COMPLAINED = {
  type: 'email.complained',
  created_at: '2026-01-01T00:00:00.000Z',
  data: {
    created_at: '2026-01-01T00:00:00.000Z',
    email_id: 'qa-e2e-unprocessed',
    from: 'qa@example.com',
    subject: 'qa-e2e-unprocessed-webhook',
    to: ['qa-talent-1@example.com'],
  },
} as const;

test.describe('J11 emails and unsubscribe', { tag: ['@J11'] }, () => {
  test(`${journey(11, 'I236-11')} the unsubscribe route refuses a request with no signature`, {
    tag: ['@public'],
  }, async ({ request }) => {
    const response = await request.get('/api/email/unsubscribe');
    expect(response.status()).toBe(400);
  });

  test(`${ac('#242/I242-19')} an unsigned or bad-signature delivery webhook is rejected with 401`, {
    tag: ['@public'],
  }, async ({ request }) => {
    const unsigned = await request.post(WEBHOOK, { data: COMPLAINED });
    expect(unsigned.status(), 'unsigned').toBe(401);

    const badSignature = await request.post(WEBHOOK, {
      data: COMPLAINED,
      headers: {
        'svix-id': 'msg_qa_e2e_bad_sig',
        'svix-timestamp': String(Math.floor(Date.now() / 1000)),
        'svix-signature': 'v1,deadbeefdeadbeefdeadbeefdeadbeef',
      },
    });
    expect(badSignature.status(), 'bad signature').toBe(401);
  });

  test(`${journey(11, 'I236-11')} a signed-in talent can read and save email preferences`, async ({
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
