// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Exit Bar S6 / #256: a burst gets 429; a spoofed client IP does not change
// the bucket.
import type { APIRequestContext, APIResponse } from '@playwright/test';
import { ac } from '../support/ac';
import { expect, test } from '../support/fixtures';

const BURST_PATH = '/api/og/get';
const BURST_COUNT = 61;
const CONCURRENT = 10;
const WINDOW_MS = 60_000;
const MIN_REMAINING_MS = 35_000;

const waitMs = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const msUntilNextMinute = (now = Date.now()): number =>
  WINDOW_MS - (now % WINDOW_MS);

/**
 * Upstash fixed-window 60/min resets on the minute. If the current
 * window has too little time left, wait for the next one so the burst
 * and the spoofed follow-up share a window.
 */
const waitForFreshWindow = async (
  request: APIRequestContext,
): Promise<void> => {
  const probe = await request.get(BURST_PATH);
  const resetHeader = probe.headers()['x-ratelimit-reset'];
  const resetSec = Number(resetHeader ?? '');
  let remainingMs = msUntilNextMinute();
  if (Number.isFinite(resetSec) && resetSec > 0) {
    remainingMs = resetSec * 1000 - Date.now();
  }
  if (remainingMs > 0 && remainingMs < MIN_REMAINING_MS) {
    await waitMs(remainingMs + 50);
  }
};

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
  test(`${ac('#134/S6', '#140/S6', 'I256-3', 'I256-2', 'I215-3')} a 61-request burst returns 429 and a spoofed client IP does not open a new bucket`, async ({
    request,
  }) => {
    const home = await (await request.get('/')).text();
    expect(home.toLowerCase()).not.toContain('upstash not configured');
    expect(home.toLowerCase()).not.toContain(
      'rate-limit store is not configured',
    );
    await waitForFreshWindow(request);
    const limited = await firstTooManyRequests(request);
    expect(limited.status()).toBe(429);
    const spoofed = await request.get(BURST_PATH, {
      headers: {
        'x-forwarded-for': '203.0.113.9',
        'x-real-ip': '203.0.113.9',
      },
    });
    expect(spoofed.status()).toBe(429);
  });
});
