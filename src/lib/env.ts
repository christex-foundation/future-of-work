const APP_ENV_VALUES = [
  'development',
  'test',
  'staging',
  'preview',
  'production',
] as const;

export type AppEnv = (typeof APP_ENV_VALUES)[number];

function isAppEnv(value: string): value is AppEnv {
  return (APP_ENV_VALUES as readonly string[]).includes(value);
}

function readAppEnv(): AppEnv {
  const value = process.env.APP_ENV?.trim();
  if (!value) {
    throw new Error(
      `Missing required environment variable APP_ENV. Expected one of: ${APP_ENV_VALUES.join(', ')}.`,
    );
  }
  if (!isAppEnv(value)) {
    throw new Error(
      `APP_ENV must be one of: ${APP_ENV_VALUES.join(', ')}. Received "${value}".`,
    );
  }
  return value;
}

function readSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!configured) {
    throw new Error(
      'Missing required environment variable NEXT_PUBLIC_SITE_URL.',
    );
  }
  const withProtocol = /^https?:\/\//i.test(configured)
    ? configured
    : `https://${configured}`;
  return withProtocol.replace(/\/+$/, '');
}

function isAgentEmailHost(value: string): boolean {
  return !value.includes('@') && !/^[a-z][a-z0-9+.-]*:\/\//i.test(value);
}

function readAgentEmailDomain(): string {
  const configured = process.env.AGENT_EMAIL_DOMAIN?.trim();
  if (configured) {
    if (!isAgentEmailHost(configured)) {
      throw new Error(
        'AGENT_EMAIL_DOMAIN must be a host, with no @ and no scheme.',
      );
    }
    return configured;
  }
  const appEnv = readAppEnv();
  if (appEnv === 'development' || appEnv === 'test') {
    return 'agents.example.invalid';
  }
  throw new Error('Missing required environment variable AGENT_EMAIL_DOMAIN.');
}

/**
 * Runs when this module loads in Node. The browser bundle skips it:
 * `APP_ENV` is not a public variable, and `NEXT_PUBLIC_SITE_URL` is inlined.
 */
function assertBootEnv(): void {
  const appEnv = readAppEnv();
  readSiteUrl();
  getAgentEmailDomain();
  if (appEnv === 'production' && process.env.SKIP_EMAIL_VALIDATION === 'true') {
    throw new Error(
      'SKIP_EMAIL_VALIDATION must not be true when APP_ENV is production.',
    );
  }
}

if (typeof window === 'undefined') {
  assertBootEnv();
}

export function getAppEnv(): AppEnv {
  return readAppEnv();
}

export function getSiteUrl(): string {
  return readSiteUrl();
}

export function getAgentEmailDomain(): string {
  return readAgentEmailDomain();
}

export function isProduction(): boolean {
  return getAppEnv() === 'production';
}
