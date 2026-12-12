// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Exit Bar S6 / #256: a burst gets 429; a spoofed client IP does not change
// the bucket. Staging /api/og/get is a fixed, minute-aligned 60/min
// window shared across instances (x-ratelimit-limit 60). 121 sequential
// requests cover a straddle of the reset; stop at the first 429.
// Concurrent sockets from this runner spread across NAT source IPs and
// never fill one bucket. Sequential keep-alive is one client. A unique
// query per request avoids CDN coalescing of identical GETs.
import type { APIRequestContext, APIResponse } from '@playwright/test';
import { ac } from '../support/ac';
import { expect, test } from '../support/fixtures';

const BURST_PATH = '/api/og/get';
const BURST_COUNT = 121;
const RATE_LIMIT = 60;

const burstUrl = (nonce: string, n: number): string =>
  `${BURST_PATH}?n=${nonce}-${n}`;

const firstTooManyRequests = async (
  request: APIRequestContext,
  nonce: string,
): Promise<APIResponse> => {
  for (let n = 0; n < BURST_COUNT; n += 1) {
    const response = await request.get(burstUrl(nonce, n));
    if (response.status() === 429) {
      return response;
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
    const nonce = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    const limited = await firstTooManyRequests(request, nonce);
    expect(limited.status()).toBe(429);
    const headers = limited.headers();
    expect(headers['x-ratelimit-limit']).toBe(String(RATE_LIMIT));
    expect(headers['x-ratelimit-remaining']).toBe('0');
    expect(headers['x-ratelimit-reset']).toBeTruthy();
    const spoofed = await request.get(burstUrl(nonce, BURST_COUNT), {
      headers: {
        'x-forwarded-for': '203.0.113.9',
        'x-real-ip': '203.0.113.9',
      },
    });
    expect(spoofed.status()).toBe(429);
  });
});
