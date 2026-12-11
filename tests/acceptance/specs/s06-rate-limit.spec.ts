// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Exit Bar S6 / #256: a burst gets 429; a spoofed client IP does not change
// the bucket.
import { ac } from '../support/ac';
import { expect, test } from '../support/fixtures';

const BURST_PATH = '/api/og/get';
const BURST_COUNT = 61;

const S6_IDS = ['#134/S6', '#140/S6'] as const;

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
      let last = 0;
      for (let i = 0; i < BURST_COUNT; i += 1) {
        last = (await request.get(BURST_PATH)).status();
      }
      expect(last).toBe(429);
    });

    test(`${ac(s6, 'I256-2')} a spoofed X-Forwarded-For header does not open a new bucket`, async ({
      request,
    }) => {
      for (let i = 0; i < BURST_COUNT; i += 1) {
        await request.get(BURST_PATH);
      }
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
