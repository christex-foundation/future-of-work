// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { FeatureFlags, FlagName } from './flags';

const FLAG_NAMES = [
  'FEATURE_LEARN',
  'FEATURE_JOBS_V2',
  'FEATURE_REPORTING',
] as const satisfies readonly FlagName[];

const ENV_KEYS = [
  'APP_ENV',
  'NEXT_PUBLIC_SITE_URL',
  'SKIP_EMAIL_VALIDATION',
  'AGENT_EMAIL_DOMAIN',
  'MAIL_CAPTURE',
  'MAIL_CAPTURE_SECRET',
  ...FLAG_NAMES,
] as const;

const original: Record<(typeof ENV_KEYS)[number], string | undefined> = {
  APP_ENV: process.env.APP_ENV,
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  SKIP_EMAIL_VALIDATION: process.env.SKIP_EMAIL_VALIDATION,
  AGENT_EMAIL_DOMAIN: process.env.AGENT_EMAIL_DOMAIN,
  MAIL_CAPTURE: process.env.MAIL_CAPTURE,
  MAIL_CAPTURE_SECRET: process.env.MAIL_CAPTURE_SECRET,
  FEATURE_LEARN: process.env.FEATURE_LEARN,
  FEATURE_JOBS_V2: process.env.FEATURE_JOBS_V2,
  FEATURE_REPORTING: process.env.FEATURE_REPORTING,
};

function clearEnv(): void {
  for (const key of ENV_KEYS) {
    delete process.env[key];
  }
}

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

interface FlagsModule {
  readonly FLAG_NAMES: readonly FlagName[];
  readonly isFlagEnabled: (name: FlagName) => boolean;
  readonly flags: () => FeatureFlags;
}

async function loadFlags(): Promise<FlagsModule> {
  return import('./flags');
}

beforeEach(() => {
  vi.resetModules();
  clearEnv();
});

afterEach(() => {
  restoreEnv();
});

describe('flags', () => {
  it('reports each flag off in production even when the env var is true', async () => {
    process.env.APP_ENV = 'production';
    process.env.NEXT_PUBLIC_SITE_URL = 'https://example.com';
    process.env.AGENT_EMAIL_DOMAIN = 'agents.example.com';
    process.env.FEATURE_LEARN = 'true';
    process.env.FEATURE_JOBS_V2 = 'true';
    process.env.FEATURE_REPORTING = 'true';

    const { FLAG_NAMES: names, flags, isFlagEnabled } = await loadFlags();
    const snapshot = flags();

    expect(names).toEqual([
      'FEATURE_LEARN',
      'FEATURE_JOBS_V2',
      'FEATURE_REPORTING',
    ]);
    for (const name of names) {
      expect(isFlagEnabled(name)).toBe(false);
      expect(snapshot[name]).toBe(false);
    }
  });

  it('reports a flag on in development when the env var is true', async () => {
    process.env.APP_ENV = 'development';
    process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
    process.env.FEATURE_LEARN = 'true';

    const { isFlagEnabled, flags } = await loadFlags();

    expect(isFlagEnabled('FEATURE_LEARN')).toBe(true);
    expect(flags().FEATURE_LEARN).toBe(true);
    expect(flags().FEATURE_JOBS_V2).toBe(false);
    expect(flags().FEATURE_REPORTING).toBe(false);
  });
});
