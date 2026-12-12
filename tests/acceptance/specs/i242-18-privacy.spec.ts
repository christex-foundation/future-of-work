// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// I242-18: over J1–J13, logs and recorded URLs carry no email, phone,
// sign-in code, API key or token. Server app logs are not exposed on
// staging; this spec scans client-visible URLs, console, HTML and API
// bodies instead.
import { ac } from '../support/ac';
import { SEED } from '../support/data';
import { accountFor, missingVars } from '../support/env';
import { expect, test } from '../support/fixtures';

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PHONE_RE = /(?:\+|tel:)\d{8,15}\b/gi;
const URL_SECRET_RE = /[?&#](?:email|otp|token|key)=/i;
const TOKEN_RE =
  /\b(?:sk_live_|rk_live_|whsec_|Bearer\s+[A-Za-z0-9._-]{12,}|eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9._-]{8,})/;
const ORG_SUPPORT_EMAIL = 'eng@christex.foundation';

const PAGES = [
  '/',
  '/earn/all',
  `/earn/listing/${SEED.openBounty.slug}`,
] as const;

const hitsIn = (
  label: string,
  text: string,
  allowedEmails: ReadonlySet<string>,
): readonly string[] => {
  const hits: string[] = [];
  if (URL_SECRET_RE.test(text) || TOKEN_RE.test(text)) {
    hits.push(`${label}: secret or sign-in field`);
  }
  for (const match of text.match(EMAIL_RE) ?? []) {
    if (!allowedEmails.has(match.toLowerCase())) {
      hits.push(`${label}: email`);
    }
  }
  if (PHONE_RE.test(text)) {
    hits.push(`${label}: phone`);
  }
  return hits;
};

test.describe('I242-18 privacy across the run', { tag: ['@public'] }, () => {
  test(`${ac('#242/I242-18')} recorded URLs, console output and API bodies carry no email, phone, sign-in code, API key or token`, async ({
    talentPage,
  }) => {
    const account = accountFor('talent');
    if (account === undefined) {
      test.skip(true, `blocked: set ${missingVars('talent').join(' and ')}`);
      return;
    }
    const allowedEmails = new Set([
      account.email.toLowerCase(),
      ORG_SUPPORT_EMAIL,
    ]);
    const hits: string[] = [];
    const consoleLines: string[] = [];
    talentPage.on('console', (msg) => {
      consoleLines.push(msg.text());
    });
    const seenUrls: string[] = [];
    talentPage.on('request', (request) => {
      seenUrls.push(request.url());
    });
    talentPage.on('response', (response) => {
      seenUrls.push(response.url());
    });

    for (const path of PAGES) {
      const response = await talentPage.goto(path, {
        waitUntil: 'domcontentloaded',
      });
      seenUrls.push(talentPage.url());
      const html = await talentPage.content();
      hits.push(
        ...hitsIn(`html ${path}`, html, allowedEmails),
        ...hitsIn(`nav ${path}`, talentPage.url(), new Set()),
      );
      if (response !== null) {
        hits.push(...hitsIn(`goto ${path}`, response.url(), new Set()));
      }
    }

    for (const path of ['/api/user', '/api/listings', '/healthz'] as const) {
      const response = await talentPage.request.get(path);
      hits.push(...hitsIn(`api ${path}`, await response.text(), allowedEmails));
      hits.push(...hitsIn(`api-url ${path}`, response.url(), new Set()));
    }

    for (const url of seenUrls) {
      hits.push(...hitsIn(`url ${new URL(url).pathname}`, url, new Set()));
    }
    for (const [index, line] of consoleLines.entries()) {
      hits.push(...hitsIn(`console ${index}`, line, allowedEmails));
    }

    expect(hits).toEqual([]);
  });
});
