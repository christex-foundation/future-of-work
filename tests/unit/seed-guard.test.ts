// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { afterEach, describe, expect, it } from 'vitest';

import { assertSeedAllowed } from '../../prisma/seed';

const previous = {
  SEED_ALLOW: process.env.SEED_ALLOW,
  VERCEL_ENV: process.env.VERCEL_ENV,
  APP_ENV: process.env.APP_ENV,
  DATABASE_URL: process.env.DATABASE_URL,
  DATABASE_URL_UNPOOLED: process.env.DATABASE_URL_UNPOOLED,
  PRODUCTION_DATABASE_URL: process.env.PRODUCTION_DATABASE_URL,
  STAGING_NEON_ENDPOINT: process.env.STAGING_NEON_ENDPOINT,
};

const restore = (key: keyof typeof previous): void => {
  const value = previous[key];
  if (value === undefined) {
    delete process.env[key];
  } else {
    process.env[key] = value;
  }
};

const allowSeedEnv = (): void => {
  process.env.SEED_ALLOW = 'staging';
  delete process.env.VERCEL_ENV;
  process.env.APP_ENV = 'test';
};

afterEach(() => {
  restore('SEED_ALLOW');
  restore('VERCEL_ENV');
  restore('APP_ENV');
  restore('DATABASE_URL');
  restore('DATABASE_URL_UNPOOLED');
  restore('PRODUCTION_DATABASE_URL');
  restore('STAGING_NEON_ENDPOINT');
});

describe('assertSeedAllowed host guard', () => {
  it('refuses PRODUCTION in any case after trim', () => {
    allowSeedEnv();
    process.env.APP_ENV = 'PRODUCTION';
    expect(() => assertSeedAllowed()).toThrow(/production environment/);
    process.env.APP_ENV = 'production ';
    expect(() => assertSeedAllowed()).toThrow(/production environment/);
  });

  it('keeps SEED_ALLOW an exact match', () => {
    allowSeedEnv();
    process.env.SEED_ALLOW = 'STAGING';
    process.env.DATABASE_URL = 'postgresql://u:p@db.example.invalid/app';
    process.env.STAGING_NEON_ENDPOINT = 'db.example.invalid';
    delete process.env.PRODUCTION_DATABASE_URL;
    expect(() => assertSeedAllowed()).toThrow(/SEED_ALLOW=staging/);
  });

  it('refuses a pooled host for the same database as PRODUCTION_DATABASE_URL', () => {
    allowSeedEnv();
    process.env.DATABASE_URL =
      'postgresql://u:p@ep-qa-pooler.example.invalid/app';
    process.env.PRODUCTION_DATABASE_URL =
      'postgresql://u:p@ep-qa.example.invalid/app';
    delete process.env.STAGING_NEON_ENDPOINT;
    expect(() => assertSeedAllowed()).toThrow(
      /database host matches PRODUCTION_DATABASE_URL/,
    );
  });

  it('refuses a direct host for the same database as a pooled PRODUCTION_DATABASE_URL', () => {
    allowSeedEnv();
    process.env.DATABASE_URL = 'postgresql://u:p@ep-qa.example.invalid/app';
    process.env.PRODUCTION_DATABASE_URL =
      'postgresql://u:p@ep-qa-pooler.example.invalid/app';
    expect(() => assertSeedAllowed()).toThrow(
      /database host matches PRODUCTION_DATABASE_URL/,
    );
  });

  it('ignores DATABASE_URL_UNPOOLED when DATABASE_URL is a different host', () => {
    allowSeedEnv();
    process.env.DATABASE_URL = 'postgresql://u:p@db.example.invalid/app';
    process.env.DATABASE_URL_UNPOOLED =
      'postgresql://u:p@ep-qa.example.invalid/app';
    process.env.PRODUCTION_DATABASE_URL =
      'postgresql://u:p@ep-qa.example.invalid/app';
    expect(() => assertSeedAllowed()).not.toThrow();
  });

  it('refuses when PRODUCTION_DATABASE_URL is unset and the staging marker is missing', () => {
    allowSeedEnv();
    process.env.DATABASE_URL = 'postgresql://u:p@db.example.invalid/app';
    delete process.env.PRODUCTION_DATABASE_URL;
    delete process.env.STAGING_NEON_ENDPOINT;
    expect(() => assertSeedAllowed()).toThrow(
      /PRODUCTION_DATABASE_URL is unset \(empty-prefix\)/,
    );
  });

  it('allows when PRODUCTION_DATABASE_URL is unset and STAGING_NEON_ENDPOINT matches DATABASE_URL', () => {
    allowSeedEnv();
    process.env.DATABASE_URL = 'postgresql://u:p@db.example.invalid/app';
    delete process.env.PRODUCTION_DATABASE_URL;
    process.env.STAGING_NEON_ENDPOINT = 'db.example.invalid';
    expect(() => assertSeedAllowed()).not.toThrow();
  });

  it('refuses the same host when only letter case differs', () => {
    allowSeedEnv();
    process.env.DATABASE_URL = 'postgresql://u:p@EP-QA.example.invalid/app';
    process.env.PRODUCTION_DATABASE_URL =
      'postgresql://u:p@ep-qa.example.invalid/app';
    expect(() => assertSeedAllowed()).toThrow(
      /database host matches PRODUCTION_DATABASE_URL/,
    );
  });

  it('refuses when a host query names the production database', () => {
    allowSeedEnv();
    process.env.DATABASE_URL =
      'postgresql://u:p@staging.example.invalid/app?host=ep-qa-pooler.example.invalid';
    process.env.PRODUCTION_DATABASE_URL =
      'postgresql://u:p@ep-qa.example.invalid/app';
    expect(() => assertSeedAllowed()).toThrow(
      /database host matches PRODUCTION_DATABASE_URL/,
    );
  });

  it('refuses an empty DATABASE_URL host when PRODUCTION_DATABASE_URL is set', () => {
    allowSeedEnv();
    process.env.DATABASE_URL = 'postgresql://u:p@/app';
    process.env.PRODUCTION_DATABASE_URL =
      'postgresql://u:p@ep-qa.example.invalid/app';
    expect(() => assertSeedAllowed()).toThrow(
      /DATABASE_URL host could not be compared/,
    );
  });
});
