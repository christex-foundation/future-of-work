// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// I255: captured-mail read route. Secret-gated. Production and a wrong
// secret are 404. #250 lands the route; a missing secret is still 404.
import type { APIRequestContext } from '@playwright/test';
import { expect, test } from '../support/fixtures';
import { ac } from '../support/ac';
import {
  CAPTURED_MAIL_PATH,
  getCapturedMail,
  MAIL_CAPTURE_HEADER,
  mailCaptureSecret,
} from '../support/captured-mail';
import { createSharedRun } from '../support/run-cache';

const SAMPLE_TO = 'qa-talent-1@example.com';

interface CapturedMailRun {
  readonly status: number;
  readonly messagesIsArray: boolean;
  readonly first:
    | {
        readonly to: string;
        readonly subject: string;
        readonly template: string;
        readonly body: string;
        readonly linksIsArray: boolean;
      }
    | undefined;
}

const capturedMail = createSharedRun<CapturedMailRun>('i255-mail');

async function collectCapturedMail(
  request: APIRequestContext,
): Promise<CapturedMailRun> {
  const response = await getCapturedMail(request, SAMPLE_TO);
  const body = (await response.json()) as {
    messages: ReadonlyArray<{
      to: string;
      subject: string;
      body: string;
      template: string;
      links: readonly string[];
    }>;
  };
  const first = body.messages[0];
  return {
    status: response.status(),
    messagesIsArray: Array.isArray(body.messages),
    first:
      first === undefined
        ? undefined
        : {
            to: first.to,
            subject: first.subject,
            template: first.template,
            body: first.body,
            linksIsArray: Array.isArray(first.links),
          },
  };
}

function assertCapturedMailFields(run: CapturedMailRun): void {
  expect(run.status).toBe(200);
  expect(run.messagesIsArray).toBe(true);
  expect(run.first, 'at least one captured message').toBeDefined();
  expect(run.first?.to ?? '').not.toBe('');
  expect(run.first?.subject ?? '').not.toBe('');
  expect(run.first?.template ?? '').not.toBe('');
  expect(typeof run.first?.body).toBe('string');
  expect(run.first?.linksIsArray).toBe(true);
}

test.describe('captured mail', { tag: ['@public'] }, () => {
  test(`${ac('I255-2')} a missing capture secret is 404`, async ({
    request,
  }) => {
    const response = await request.get(`${CAPTURED_MAIL_PATH}?to=${SAMPLE_TO}`);
    expect(response.status()).toBe(404);
  });

  test(`${ac('I255-2')} a wrong capture secret is 404`, async ({ request }) => {
    const response = await request.get(
      `${CAPTURED_MAIL_PATH}?to=${SAMPLE_TO}`,
      {
        headers: { [MAIL_CAPTURE_HEADER]: 'qa-wrong-capture-secret' },
      },
    );
    expect(response.status()).toBe(404);
  });

  test(`${ac('I255-1')} the captured-mail read route returns recipient, subject, body, template and links`, async ({
    request,
  }) => {
    const secret = mailCaptureSecret();
    test.skip(
      secret.length === 0,
      'blocked: set MAIL_CAPTURE_SECRET to read captured staging mail',
    );
    assertCapturedMailFields(
      await capturedMail.requireAsync(() => collectCapturedMail(request)),
    );
  });

  test(`${ac('I255-2')} the captured-mail read route returns recipient, subject, body, template and links`, async ({
    request,
  }) => {
    const secret = mailCaptureSecret();
    test.skip(
      secret.length === 0,
      'blocked: set MAIL_CAPTURE_SECRET to read captured staging mail',
    );
    assertCapturedMailFields(
      await capturedMail.requireAsync(() => collectCapturedMail(request)),
    );
  });
});
