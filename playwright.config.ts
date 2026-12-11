// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { defineConfig } from '@playwright/test';
import {
  assertAllowedHost,
  targetBaseUrl,
} from './tests/acceptance/support/env';

const baseURL = targetBaseUrl();
assertAllowedHost(baseURL);

// The journeys run against a deployed develop (or a named preview). They do
// not start a server and do not touch the database. Fixtures come from the
// synthetic seed (docs/dev-staging-data.md).
export default defineConfig({
  testDir: 'tests/acceptance/specs',
  outputDir: 'test-results',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: !!process.env.CI,
  reporter: [
    ['list'],
    ['json', { outputFile: 'test-results/report.json' }],
    ['junit', { outputFile: 'test-results/junit.xml' }],
    ['./tests/acceptance/support/quarantine-reporter.ts'],
  ],
  use: {
    baseURL,
    browserName: 'chromium',
    viewport: { width: 1280, height: 720 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    extraHTTPHeaders:
      process.env.VERCEL_AUTOMATION_BYPASS_SECRET &&
      new URL(baseURL).protocol === 'https:'
        ? {
            'x-vercel-protection-bypass':
              process.env.VERCEL_AUTOMATION_BYPASS_SECRET,
          }
        : {},
  },
});
