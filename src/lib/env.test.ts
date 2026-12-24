import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ENV_KEYS = [
  'APP_ENV',
  'NEXT_PUBLIC_SITE_URL',
  'SKIP_EMAIL_VALIDATION',
  'VERCEL_URL',
  'VERCEL_BRANCH_URL',
  'AGENT_EMAIL_DOMAIN',
  'MAIL_CAPTURE',
  'MAIL_CAPTURE_SECRET',
] as const;

const original: Record<(typeof ENV_KEYS)[number], string | undefined> = {
  APP_ENV: process.env.APP_ENV,
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  SKIP_EMAIL_VALIDATION: process.env.SKIP_EMAIL_VALIDATION,
  VERCEL_URL: process.env.VERCEL_URL,
  VERCEL_BRANCH_URL: process.env.VERCEL_BRANCH_URL,
  AGENT_EMAIL_DOMAIN: process.env.AGENT_EMAIL_DOMAIN,
  MAIL_CAPTURE: process.env.MAIL_CAPTURE,
  MAIL_CAPTURE_SECRET: process.env.MAIL_CAPTURE_SECRET,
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
  readonly getAgentEmailDomain: () => string;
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
    process.env.AGENT_EMAIL_DOMAIN = 'agents.example.com';
    process.env.SKIP_EMAIL_VALIDATION = 'true';

    await expect(loadEnv()).rejects.toThrow(/SKIP_EMAIL_VALIDATION/);
  });

  it('throws when production sets MAIL_CAPTURE', async () => {
    process.env.APP_ENV = 'production';
    process.env.NEXT_PUBLIC_SITE_URL = 'https://example.com';
    process.env.AGENT_EMAIL_DOMAIN = 'agents.example.com';
    process.env.MAIL_CAPTURE = 'true';
    process.env.MAIL_CAPTURE_SECRET = 'unit-test-secret';

    await expect(loadEnv()).rejects.toThrow(/MAIL_CAPTURE/);
  });

  it('throws when production sets MAIL_CAPTURE_SECRET', async () => {
    process.env.APP_ENV = 'production';
    process.env.NEXT_PUBLIC_SITE_URL = 'https://example.com';
    process.env.AGENT_EMAIL_DOMAIN = 'agents.example.com';
    process.env.MAIL_CAPTURE_SECRET = 'unit-test-secret';

    await expect(loadEnv()).rejects.toThrow(/MAIL_CAPTURE_SECRET/);
  });

  it('throws when MAIL_CAPTURE is true without MAIL_CAPTURE_SECRET', async () => {
    process.env.APP_ENV = 'staging';
    process.env.NEXT_PUBLIC_SITE_URL = 'https://example.com';
    process.env.AGENT_EMAIL_DOMAIN = 'agents.example.com';
    process.env.MAIL_CAPTURE = 'true';

    await expect(loadEnv()).rejects.toThrow(/MAIL_CAPTURE_SECRET/);
  });

  it('returns the site URL in the browser without APP_ENV', async () => {
    vi.stubGlobal('window', {});
    process.env.NEXT_PUBLIC_SITE_URL = 'https://example.com/';

    const env = await loadEnv();

    expect(env.getSiteUrl()).toBe('https://example.com');
  });

  it('throws in production without NEXT_PUBLIC_SITE_URL even when VERCEL_URL is set', async () => {
    process.env.APP_ENV = 'production';
    process.env.VERCEL_URL = 'preview.example.com';

    await expect(loadEnv()).rejects.toThrow(/NEXT_PUBLIC_SITE_URL/);
  });

  it('prefers NEXT_PUBLIC_SITE_URL over VERCEL_URL and VERCEL_BRANCH_URL', async () => {
    process.env.APP_ENV = 'preview';
    process.env.NEXT_PUBLIC_SITE_URL = 'https://app.example.com';
    process.env.VERCEL_URL = 'preview.example.com';
    process.env.VERCEL_BRANCH_URL = 'branch.preview.example.com';
    process.env.AGENT_EMAIL_DOMAIN = 'agents.example.com';

    const env = await loadEnv();

    expect(env.getSiteUrl()).toBe('https://app.example.com');
  });

  it('accepts preview and does not treat it as production', async () => {
    process.env.APP_ENV = 'preview';
    process.env.NEXT_PUBLIC_SITE_URL = 'https://example.com';
    process.env.AGENT_EMAIL_DOMAIN = 'agents.example.com';
    process.env.SKIP_EMAIL_VALIDATION = 'true';

    const env = await loadEnv();

    expect(env.getAppEnv()).toBe('preview');
    expect(env.isProduction()).toBe(false);
  });

  it('reads APP_ENV and the site URL', async () => {
    process.env.APP_ENV = 'production';
    process.env.NEXT_PUBLIC_SITE_URL = 'https://example.com/';
    process.env.AGENT_EMAIL_DOMAIN = 'agents.example.com';

    const env = await loadEnv();

    expect(env.getAppEnv()).toBe('production');
    expect(env.getSiteUrl()).toBe('https://example.com');
    expect(env.isProduction()).toBe(true);
  });

  it('uses the agent email domain placeholder in development', async () => {
    process.env.APP_ENV = 'development';
    process.env.NEXT_PUBLIC_SITE_URL = 'https://example.com';

    const env = await loadEnv();

    expect(env.getAgentEmailDomain()).toBe('agents.example.invalid');
  });

  it('uses the agent email domain placeholder in test', async () => {
    process.env.APP_ENV = 'test';
    process.env.NEXT_PUBLIC_SITE_URL = 'https://example.com';

    const env = await loadEnv();

    expect(env.getAgentEmailDomain()).toBe('agents.example.invalid');
  });

  it.each(['production', 'staging', 'preview'] as const)(
    'throws in %s when AGENT_EMAIL_DOMAIN is unset',
    async (appEnv) => {
      process.env.APP_ENV = appEnv;
      process.env.NEXT_PUBLIC_SITE_URL = 'https://example.com';

      await expect(loadEnv()).rejects.toThrow(
        'Missing required environment variable AGENT_EMAIL_DOMAIN.',
      );
    },
  );

  it('uses the configured agent email domain', async () => {
    process.env.APP_ENV = 'production';
    process.env.NEXT_PUBLIC_SITE_URL = 'https://example.com';
    process.env.AGENT_EMAIL_DOMAIN = '  agents.christex.foundation  ';

    const env = await loadEnv();

    expect(env.getAgentEmailDomain()).toBe('agents.christex.foundation');
  });

  it('prefers the configured agent email domain over the development placeholder', async () => {
    process.env.APP_ENV = 'development';
    process.env.NEXT_PUBLIC_SITE_URL = 'https://example.com';
    process.env.AGENT_EMAIL_DOMAIN = 'agents.local.test';

    const env = await loadEnv();

    expect(env.getAgentEmailDomain()).toBe('agents.local.test');
  });

  it('throws when AGENT_EMAIL_DOMAIN contains @', async () => {
    process.env.APP_ENV = 'test';
    process.env.NEXT_PUBLIC_SITE_URL = 'https://example.com';
    process.env.AGENT_EMAIL_DOMAIN = 'agents@example.invalid';

    await expect(loadEnv()).rejects.toThrow(/no @ and no scheme/);
  });

  it('throws when AGENT_EMAIL_DOMAIN has a scheme', async () => {
    process.env.APP_ENV = 'test';
    process.env.NEXT_PUBLIC_SITE_URL = 'https://example.com';
    process.env.AGENT_EMAIL_DOMAIN = 'https://agents.example.invalid';

    await expect(loadEnv()).rejects.toThrow(/no @ and no scheme/);
  });
});
