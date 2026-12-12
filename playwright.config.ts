// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { defineConfig } from '@playwright/test';
import {
  assertAllowedHost,
  targetBaseUrl,
} from './tests/acceptance/support/env';

const baseURL = targetBaseUrl();
assertAllowedHost(baseURL);

const inCi = !!process.env.CI;

// The journeys run against a deployed develop (or a named preview). They
// do not start a server and do not touch the database. Fixtures come from the
// synthetic seed (docs/dev-staging-data.md).
export default defineConfig({
  outputDir: 'test-results',
  timeout: 90_000,
  globalTimeout: 9 * 60 * 1000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  // 1 worker for now. Raise to 3 only after 5 stable Tick runs.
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
    actionTimeout: 10_000,
    navigationTimeout: 30_000,
    trace: inCi ? 'off' : 'retain-on-failure',
    screenshot: inCi ? 'off' : 'only-on-failure',
    video: inCi ? 'off' : 'retain-on-failure',
  },
  projects: [
    {
      name: 'setup',
      testDir: 'tests',
      testMatch: /auth\.setup\.ts/,
    },
    {
      name: 'chromium',
      testDir: 'tests/acceptance/specs',
      testMatch: /.*\.spec\.ts/,
      dependencies: ['setup'],
    },
  ],
});
