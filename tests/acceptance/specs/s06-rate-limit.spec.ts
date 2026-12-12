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
import { createSharedRun, withTargetRequest } from '../support/run-cache';

const BURST_PATH = '/api/og/get';
const BURST_COUNT = 121;
const RATE_LIMIT = 60;

interface BurstRun {
  readonly homeHasUpstash: boolean;
  readonly homeHasNotConfigured: boolean;
  readonly limitedStatus: number;
  readonly xRatelimitLimit: string;
  readonly xRatelimitRemaining: string;
  readonly xRatelimitReset: string;
  readonly spoofedStatus: number;
}

const burst = createSharedRun<BurstRun>('s06');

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

async function captureBurst(): Promise<BurstRun> {
  return withTargetRequest(async (request) => {
    const started = Date.now();
    const home = (await (await request.get('/')).text()).toLowerCase();
    const nonce = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    const limited = await firstTooManyRequests(request, nonce);
    const headers = limited.headers();
    const spoofed = await request.get(burstUrl(nonce, BURST_COUNT), {
      headers: {
        'x-forwarded-for': '203.0.113.9',
        'x-real-ip': '203.0.113.9',
      },
    });
    console.log(`[s06] burst ${Date.now() - started}ms`);
    return {
      homeHasUpstash: home.includes('upstash not configured'),
      homeHasNotConfigured: home.includes('rate-limit store is not configured'),
      limitedStatus: limited.status(),
      xRatelimitLimit: headers['x-ratelimit-limit'] ?? '',
      xRatelimitRemaining: headers['x-ratelimit-remaining'] ?? '',
      xRatelimitReset: headers['x-ratelimit-reset'] ?? '',
      spoofedStatus: spoofed.status(),
    };
  });
}

function assertRealStore(run: BurstRun): void {
  expect(run.homeHasUpstash).toBe(false);
  expect(run.homeHasNotConfigured).toBe(false);
}

function assertLimited(run: BurstRun): void {
  expect(run.limitedStatus).toBe(429);
}

function assertRateLimitHeaders(run: BurstRun): void {
  expect(run.xRatelimitLimit).toBe(String(RATE_LIMIT));
  expect(run.xRatelimitRemaining).toBe('0');
  expect(run.xRatelimitReset).toBeTruthy();
}

function assertSpoofedSameBucket(run: BurstRun): void {
  expect(run.spoofedStatus).toBe(429);
}

function assertS6(run: BurstRun): void {
  assertRealStore(run);
  assertLimited(run);
  assertRateLimitHeaders(run);
  assertSpoofedSameBucket(run);
}

test.describe('S6 rate limit', { tag: ['@S6', '@public'] }, () => {
  test.beforeAll(async () => {
    await burst.load(captureBurst);
  });

  test(`${ac('#134/S6')} a burst past the 60/min window returns 429 with rate-limit headers and a spoofed client IP does not open a new bucket`, () => {
    assertS6(burst.require());
  });

  test(`${ac('#140/S6')} a burst past the 60/min window returns 429 with rate-limit headers and a spoofed client IP does not open a new bucket`, () => {
    assertS6(burst.require());
  });

  test(`${ac('I256-3')} a burst with no spoofed IP headers returns 429`, () => {
    assertLimited(burst.require());
  });

  test(`${ac('I256-2')} a spoofed client IP does not open a new bucket`, () => {
    assertSpoofedSameBucket(burst.require());
  });

  test(`${ac('I215-3')} staging uses a real rate-limit store and a burst returns 429`, () => {
    const run = burst.require();
    assertRealStore(run);
    assertLimited(run);
  });
});
