// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Names only. Values come from the environment and are never committed.

export const DEFAULT_BASE_URL = 'https://cf-future-of-work.vercel.app';

export type Role = 'talent' | 'business' | 'admin';

const ROLE_EMAIL_VAR: Record<Role, string> = {
  talent: 'PRIVY_TEST_TALENT_EMAIL',
  business: 'PRIVY_TEST_BUSINESS_EMAIL',
  admin: 'PRIVY_TEST_ADMIN_EMAIL',
};

const OTP_VAR = 'PRIVY_TEST_OTP';

// Hosts these tests may write to. Production is not on this list. A host
// in PRODUCTION_HOST is refused even if it is listed here. Add a preview
// host for one run with E2E_ALLOW_HOSTS=host1,host2.
const BUILT_IN_HOSTS = [
  'cf-future-of-work.vercel.app',
  'localhost',
  '127.0.0.1',
];

const splitHostList = (raw: string | undefined): string[] =>
  (raw ?? '')
    .split(',')
    .map((host) => host.trim().toLowerCase())
    .filter((host) => host.length > 0);

export function targetBaseUrl(): string {
  return process.env.E2E_BASE_URL?.trim() || DEFAULT_BASE_URL;
}

export function assertAllowedHost(baseUrl: string): void {
  const url = new URL(baseUrl);
  const hostname = url.hostname.toLowerCase();
  const loopback = hostname === 'localhost' || hostname === '127.0.0.1';
  if (url.protocol !== 'https:' && !loopback) {
    throw new Error(
      `Refusing to run against ${url.origin}. These journeys use https, or http on localhost.`,
    );
  }
  if (splitHostList(process.env.PRODUCTION_HOST).includes(hostname)) {
    throw new Error(
      `Refusing to run against ${hostname}. PRODUCTION_HOST names this host as production.`,
    );
  }
  const extra = splitHostList(process.env.E2E_ALLOW_HOSTS);
  const allowed = new Set([...BUILT_IN_HOSTS, ...extra]);
  if (!allowed.has(hostname)) {
    throw new Error(
      `Refusing to run against ${hostname}. These journeys write synthetic data and run on develop or a preview only. Set E2E_ALLOW_HOSTS to add a non-production host.`,
    );
  }
}

export interface Account {
  readonly role: Role;
  readonly email: string;
  readonly otp: string;
}

export function missingVars(role: Role): readonly string[] {
  return [ROLE_EMAIL_VAR[role], OTP_VAR].filter(
    (name) => (process.env[name] ?? '').trim().length === 0,
  );
}

/** The Privy test login for a role, or undefined when its variables are unset. */
export function accountFor(role: Role): Account | undefined {
  if (missingVars(role).length > 0) {
    return undefined;
  }
  return {
    role,
    email: (process.env[ROLE_EMAIL_VAR[role]] ?? '').trim().toLowerCase(),
    otp: (process.env[OTP_VAR] ?? '').trim(),
  };
}

/** Fail closed instead of skipping when E2E_REQUIRE_AUTH=1. */
export function authIsRequired(): boolean {
  return process.env.E2E_REQUIRE_AUTH === '1';
}
