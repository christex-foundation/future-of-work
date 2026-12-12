// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Exit Bar S6 / #256: a burst gets 429; a spoofed client IP does not change
// the bucket.
import type { APIRequestContext, APIResponse } from '@playwright/test';
import { ac } from '../support/ac';
import { expect, test } from '../support/fixtures';

const BURST_PATH = '/api/og/get';
const BURST_COUNT = 61;
const WINDOW_MS = 60_000;
const MIN_REMAINING_MS = 35_000;

const S6_IDS = ['#134/S6', '#140/S6'] as const;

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
  for (let i = 0; i < BURST_COUNT; i += 1) {
    const response = await request.get(BURST_PATH);
    if (response.status() === 429) {
      return response;
    }
  }
  throw new Error(`no 429 after ${BURST_COUNT} requests to ${BURST_PATH}`);
};

test.describe('S6 rate limit', { tag: ['@S6', '@public'] }, () => {
  for (const s6 of S6_IDS) {
    test(`${ac(s6, 'I215-3')} staging does not warn that the rate-limit store is missing`, async ({
      request,
    }) => {
      const home = await (await request.get('/')).text();
      expect(home.toLowerCase()).not.toContain('upstash not configured');
      expect(home.toLowerCase()).not.toContain(
        'rate-limit store is not configured',
      );
    });

    test(`${ac(s6, 'I256-3')} the 61st request from one client returns 429`, async ({
      request,
    }) => {
      test.setTimeout(180_000);
      await waitForFreshWindow(request);
      const limited = await firstTooManyRequests(request);
      expect(limited.status()).toBe(429);
    });

    test(`${ac(s6, 'I256-2')} a spoofed X-Forwarded-For header does not open a new bucket`, async ({
      request,
    }) => {
      test.setTimeout(180_000);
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
  }
});
