import { resolveAgentEmailDomain } from './agent-email-domain';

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

function readAgentEmailDomain(): string {
  return resolveAgentEmailDomain(readAppEnv(), process.env.AGENT_EMAIL_DOMAIN);
}

/**
 * Production refuses any non-empty MAIL_CAPTURE or MAIL_CAPTURE_SECRET.
 * Other environments require the secret when MAIL_CAPTURE is `true`.
 * Kept here so the browser bundle of this module does not load `node:crypto`.
 */
function assertMailCaptureConfig(appEnv: AppEnv): void {
  const flag = process.env.MAIL_CAPTURE?.trim() ?? '';
  const secret = process.env.MAIL_CAPTURE_SECRET?.trim() ?? '';
  if (appEnv === 'production') {
    if (flag.length > 0 || secret.length > 0) {
      throw new Error(
        'MAIL_CAPTURE and MAIL_CAPTURE_SECRET must not be set when APP_ENV is production.',
      );
    }
    return;
  }
  if (flag === 'true' && secret.length === 0) {
    throw new Error(
      'MAIL_CAPTURE_SECRET is required when MAIL_CAPTURE is true.',
    );
  }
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
  assertMailCaptureConfig(appEnv);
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
