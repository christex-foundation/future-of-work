// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// I255: captured-mail read route. Secret-gated. Production and a wrong
// secret are 404. #250 lands the route; a missing secret is still 404.
import { expect, test } from '../support/fixtures';
import { ac } from '../support/ac';

const CAPTURED = '/api/email/captured';
const HEADER = 'x-mail-capture-secret';
const SAMPLE_TO = 'qa-talent-1@example.com';

test.use({ trace: 'off', screenshot: 'off', video: 'off' });

test.describe('captured mail', { tag: ['@public'] }, () => {
  test(`${ac('I255-2')} a missing capture secret is 404`, async ({
    request,
  }) => {
    const response = await request.get(`${CAPTURED}?to=${SAMPLE_TO}`);
    expect(response.status()).toBe(404);
  });

  test(`${ac('I255-2')} a wrong capture secret is 404`, async ({ request }) => {
    const response = await request.get(`${CAPTURED}?to=${SAMPLE_TO}`, {
      headers: { [HEADER]: 'qa-wrong-capture-secret' },
    });
    expect(response.status()).toBe(404);
  });

  test(`${ac('I255-1', 'I255-2')} the captured-mail read route returns recipient, subject, body, template and links`, async ({
    request,
  }) => {
    const secret = (process.env.MAIL_CAPTURE_SECRET ?? '').trim();
    test.skip(
      secret.length === 0,
      'blocked: set MAIL_CAPTURE_SECRET to read captured staging mail',
    );
    const response = await request.get(`${CAPTURED}?to=${SAMPLE_TO}`, {
      headers: { [HEADER]: secret },
    });
    expect(response.status()).toBe(200);
    const body = (await response.json()) as {
      messages: ReadonlyArray<{
        to: string;
        subject: string;
        body: string;
        template: string;
        links: readonly string[];
      }>;
    };
    expect(Array.isArray(body.messages)).toBe(true);
    const first = body.messages[0];
    expect(first, 'at least one captured message').toBeDefined();
    expect(first?.to ?? '').not.toBe('');
    expect(first?.subject ?? '').not.toBe('');
    expect(first?.template ?? '').not.toBe('');
    expect(typeof first?.body).toBe('string');
    expect(Array.isArray(first?.links)).toBe(true);
  });
});
