// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Exit Bar A6: a flagged-off route returns 404. FEATURE_LEARN defaults off
// outside an explicit `true` env, and is always off in production.
import fs from 'node:fs';
import { expect, test } from '../support/fixtures';
import { ac } from '../support/ac';

test.describe('A6 feature flags', { tag: ['@public'] }, () => {
  test(`${ac('A6')} FEATURE_LEARN routes are 404 while the flag is off`, async ({
    request,
  }) => {
    for (const path of ['/learn', '/learn/courses', '/api/learn']) {
      const response = await request.get(path, { maxRedirects: 0 });
      expect(response.status(), path).toBe(404);
    }
  });

  test(`${ac('A6')} flags.ts reads FEATURE_LEARN, FEATURE_JOBS_V2 and FEATURE_REPORTING`, () => {
    const source = fs.readFileSync('src/lib/flags.ts', 'utf8');
    for (const name of [
      'FEATURE_LEARN',
      'FEATURE_JOBS_V2',
      'FEATURE_REPORTING',
    ]) {
      expect(source).toContain(name);
    }
  });
});
