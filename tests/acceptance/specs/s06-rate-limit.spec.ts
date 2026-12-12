// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Exit Bar S6 / #256: a burst gets 429; a spoofed client IP does not change
// the bucket. Staging /api/og/get is a fixed, minute-aligned 60/min
// window shared across instances (x-ratelimit-limit 60). 121 requests
// covers a straddle of the reset; stop at the first 429.
import type { APIRequestContext, APIResponse } from '@playwright/test';
import { ac } from '../support/ac';
import { expect, test } from '../support/fixtures';

const BURST_PATH = '/api/og/get';
const BURST_COUNT = 121;
const CONCURRENT = 10;
const RATE_LIMIT = 60;

const firstTooManyRequests = async (
  request: APIRequestContext,
): Promise<APIResponse> => {
  for (let sent = 0; sent < BURST_COUNT; sent += CONCURRENT) {
    const batch = Math.min(CONCURRENT, BURST_COUNT - sent);
    const responses = await Promise.all(
      Array.from({ length: batch }, () => request.get(BURST_PATH)),
    );
    const limited = responses.find((response) => response.status() === 429);
    if (limited !== undefined) {
      return limited;
    }
  }
  throw new Error(`no 429 after ${BURST_COUNT} requests to ${BURST_PATH}`);
};

test.describe('S6 rate limit', { tag: ['@S6', '@public'] }, () => {
  test(`${ac('#134/S6', '#140/S6', 'I256-3', 'I256-2', 'I215-3')} a burst past the 60/min window returns 429 with rate-limit headers and a spoofed client IP does not open a new bucket`, async ({
    request,
  }) => {
    const home = await (await request.get('/')).text();
    expect(home.toLowerCase()).not.toContain('upstash not configured');
    expect(home.toLowerCase()).not.toContain(
      'rate-limit store is not configured',
    );
    const limited = await firstTooManyRequests(request);
    expect(limited.status()).toBe(429);
    const headers = limited.headers();
    expect(headers['x-ratelimit-limit']).toBe(String(RATE_LIMIT));
    expect(headers['x-ratelimit-remaining']).toBe('0');
    expect(headers['x-ratelimit-reset']).toBeTruthy();
    const spoofed = await request.get(BURST_PATH, {
      headers: {
        'x-forwarded-for': '203.0.113.9',
        'x-real-ip': '203.0.113.9',
      },
    });
    expect(spoofed.status()).toBe(429);
  });
});
