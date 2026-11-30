import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ENV_KEYS = [
  'APP_ENV',
  'NEXT_PUBLIC_SITE_URL',
  'SKIP_EMAIL_VALIDATION',
  'VERCEL_URL',
] as const;

const original: Record<(typeof ENV_KEYS)[number], string | undefined> = {
  APP_ENV: process.env.APP_ENV,
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  SKIP_EMAIL_VALIDATION: process.env.SKIP_EMAIL_VALIDATION,
  VERCEL_URL: process.env.VERCEL_URL,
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

interface EnvModule {
  readonly getAppEnv: () =>
    | 'development'
    | 'test'
    | 'staging'
    | 'preview'
    | 'production';
  readonly getSiteUrl: () => string;
  readonly isProduction: () => boolean;
}

async function loadEnv(): Promise<EnvModule> {
  return import('./env');
}

beforeEach(() => {
  vi.resetModules();
  clearEnv();
  vi.unstubAllGlobals();
});

afterEach(() => {
  restoreEnv();
  vi.unstubAllGlobals();
});

describe('env', () => {
  it('throws when APP_ENV is missing', async () => {
    process.env.NEXT_PUBLIC_SITE_URL = 'https://example.com';

    await expect(loadEnv()).rejects.toThrow(/APP_ENV/);
  });

  it('throws when NEXT_PUBLIC_SITE_URL is missing', async () => {
    process.env.APP_ENV = 'test';

    await expect(loadEnv()).rejects.toThrow(/NEXT_PUBLIC_SITE_URL/);
  });

  it('throws when production sets SKIP_EMAIL_VALIDATION', async () => {
    process.env.APP_ENV = 'production';
    process.env.NEXT_PUBLIC_SITE_URL = 'https://example.com';
    process.env.SKIP_EMAIL_VALIDATION = 'true';

    await expect(loadEnv()).rejects.toThrow(/SKIP_EMAIL_VALIDATION/);
  });

  it('returns the site URL in the browser without APP_ENV', async () => {
    vi.stubGlobal('window', {});
    process.env.NEXT_PUBLIC_SITE_URL = 'https://example.com/';

    const env = await loadEnv();

    expect(env.getSiteUrl()).toBe('https://example.com');
  });

  it('throws in production without NEXT_PUBLIC_SITE_URL even when VERCEL_URL is set', async () => {
    process.env.APP_ENV = 'production';
    process.env.VERCEL_URL = 'preview.example.vercel.app';

    await expect(loadEnv()).rejects.toThrow(/NEXT_PUBLIC_SITE_URL/);
  });

  it('accepts preview and does not treat it as production', async () => {
    process.env.APP_ENV = 'preview';
    process.env.NEXT_PUBLIC_SITE_URL = 'https://example.com';
    process.env.SKIP_EMAIL_VALIDATION = 'true';

    const env = await loadEnv();

    expect(env.getAppEnv()).toBe('preview');
    expect(env.isProduction()).toBe(false);
  });

  it('reads APP_ENV and the site URL', async () => {
    process.env.APP_ENV = 'production';
    process.env.NEXT_PUBLIC_SITE_URL = 'https://example.com/';

    const env = await loadEnv();

    expect(env.getAppEnv()).toBe('production');
    expect(env.getSiteUrl()).toBe('https://example.com');
    expect(env.isProduction()).toBe(true);
  });
});
