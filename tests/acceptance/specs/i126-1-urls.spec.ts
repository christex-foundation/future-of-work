// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// I126-1: URLs the app builds carry no email, phone, sign-in code or token.
import { ac } from '../support/ac';
import { REMOVED_URLS, SEED } from '../support/data';
import { expect, test } from '../support/fixtures';

const CAPTURED = '/api/email/captured';
const HEADER = 'x-mail-capture-secret';
const SAMPLE_TO = 'qa-talent-1@example.com';
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const PHONE_RE = /(?:\+|tel:)\d{8,15}\b/;
const SECRET_RE = /[?&#](?:email|otp|token|key)=/i;

function urlLeaks(label: string, raw: string): readonly string[] {
  const hits: string[] = [];
  if (EMAIL_RE.test(raw)) hits.push(`${label}: email`);
  if (PHONE_RE.test(raw)) hits.push(`${label}: phone`);
  if (SECRET_RE.test(raw)) hits.push(`${label}: secret field`);
  return hits;
}

test.use({ trace: 'off', screenshot: 'off', video: 'off' });

test.describe('I126-1 built URLs', { tag: ['@public'] }, () => {
  test(`${ac('#126/I126-1')} redirects and listing URLs hold no email, phone, sign-in code or token`, async ({
    request,
  }) => {
    const hits: string[] = [];
    for (const path of REMOVED_URLS) {
      const response = await request.get(path, { maxRedirects: 0 });
      const location = response.headers().location ?? '';
      if (location !== '') {
        hits.push(...urlLeaks(`redirect ${path}`, location));
      }
    }
    hits.push(...urlLeaks('listing', `/earn/listing/${SEED.openBounty.slug}`));
    expect(hits).toEqual([]);
  });

  test(`${ac('#126/I126-1')} captured-mail links hold no email, phone, sign-in code or token`, async ({
    request,
  }) => {
    const secret = (process.env.MAIL_CAPTURE_SECRET ?? '').trim();
    test.skip(
      secret.length === 0,
      'blocked: set MAIL_CAPTURE_SECRET to read captured staging mail',
    );
    const hits: string[] = [];
    const captured = await request.get(`${CAPTURED}?to=${SAMPLE_TO}`, {
      headers: { [HEADER]: secret },
    });
    expect(captured.status()).toBe(200);
    const body = (await captured.json()) as {
      messages: ReadonlyArray<{
        links: readonly string[];
        body: string;
      }>;
    };
    for (const [index, message] of body.messages.entries()) {
      for (const link of message.links) {
        hits.push(...urlLeaks(`mail ${index} ${link}`, link));
      }
      const hrefs = message.body.match(/https?:\/\/[^\s"'<>]+/g) ?? [];
      for (const href of hrefs) {
        hits.push(...urlLeaks(`mail-body ${index}`, href));
      }
    }
    expect(hits).toEqual([]);
  });
});
