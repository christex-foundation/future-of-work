const APP_ENV_VALUES = [
  'development',
  'test',
  'staging',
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

function readSiteUrl(appEnv: AppEnv): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) {
    const withProtocol = /^https?:\/\//i.test(configured)
      ? configured
      : `https://${configured}`;
    return withProtocol.replace(/\/+$/, '');
  }

  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (appEnv !== 'production' && vercelUrl) {
    return `https://${vercelUrl}`.replace(/\/+$/, '');
  }

  throw new Error(
    'Missing required environment variable NEXT_PUBLIC_SITE_URL.',
  );
}

/**
 * Runs when this module loads in Node. The browser bundle skips it:
 * `APP_ENV` is not a public variable, and `NEXT_PUBLIC_SITE_URL` is inlined.
 */
function assertBootEnv(): void {
  const appEnv = readAppEnv();
  readSiteUrl(appEnv);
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
  return readSiteUrl(readAppEnv());
}

export function isProduction(): boolean {
  return getAppEnv() === 'production';
}
