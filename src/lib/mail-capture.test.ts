// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ENV_KEYS = ['APP_ENV', 'MAIL_CAPTURE', 'MAIL_CAPTURE_SECRET'] as const;

const original: Record<(typeof ENV_KEYS)[number], string | undefined> = {
  APP_ENV: process.env.APP_ENV,
  MAIL_CAPTURE: process.env.MAIL_CAPTURE,
  MAIL_CAPTURE_SECRET: process.env.MAIL_CAPTURE_SECRET,
};

function restoreEnv(): void {
  for (const key of ENV_KEYS) {
    const value = original[key];
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
}

async function loadCapture() {
  return import('./mail-capture');
}

beforeEach(() => {
  vi.resetModules();
  delete process.env.APP_ENV;
  delete process.env.MAIL_CAPTURE;
  delete process.env.MAIL_CAPTURE_SECRET;
});

afterEach(() => {
  restoreEnv();
});

describe('mail capture config', () => {
  it('is off when the flag is unset', async () => {
    process.env.APP_ENV = 'staging';
    const { isMailCaptureEnabled } = await loadCapture();
    expect(isMailCaptureEnabled()).toBe(false);
  });

  it('is on in staging when the flag and secret are set', async () => {
    process.env.APP_ENV = 'staging';
    process.env.MAIL_CAPTURE = 'true';
    process.env.MAIL_CAPTURE_SECRET = 'unit-test-secret';
    const { isMailCaptureEnabled } = await loadCapture();
    expect(isMailCaptureEnabled()).toBe(true);
  });

  it('stays off in production even when the flag and secret are set', async () => {
    process.env.APP_ENV = 'production';
    process.env.MAIL_CAPTURE = 'true';
    process.env.MAIL_CAPTURE_SECRET = 'unit-test-secret';
    const { isMailCaptureEnabled, authorizeMailCaptureRead } =
      await loadCapture();
    expect(isMailCaptureEnabled()).toBe(false);
    expect(authorizeMailCaptureRead('unit-test-secret')).toBe(false);
  });

  it('authorizes only the matching secret header', async () => {
    process.env.APP_ENV = 'preview';
    process.env.MAIL_CAPTURE = 'true';
    process.env.MAIL_CAPTURE_SECRET = 'unit-test-secret';
    const { authorizeMailCaptureRead } = await loadCapture();
    expect(authorizeMailCaptureRead('unit-test-secret')).toBe(true);
    expect(authorizeMailCaptureRead('other-secret')).toBe(false);
    expect(authorizeMailCaptureRead(undefined)).toBe(false);
  });

  it('extracts hrefs and bare URLs from a captured body', async () => {
    const { extractMailLinks } = await loadCapture();
    const body =
      '<a href="https://example.invalid/earn/signup?invite=abc">Click</a> ' +
      'https://example.invalid/api/email/unsubscribe?email=a%40b.test&signature=deadbeef';
    expect(extractMailLinks(body)).toEqual([
      'https://example.invalid/earn/signup?invite=abc',
      'https://example.invalid/api/email/unsubscribe?email=a%40b.test&signature=deadbeef',
    ]);
  });
});
