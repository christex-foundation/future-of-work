// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { createHmac, timingSafeEqual } from 'node:crypto';

import { getStepUpCookieSecret } from './secret';
import type {
  Clock,
  PrivySession,
  StepUpClaims,
  StepUpFreshness,
  StepUpVerifyResult,
} from './types';
import {
  SENSITIVE_STEP_UP_TTL_SECONDS,
  STEP_UP_COOKIE,
  STEP_UP_TTL_SECONDS,
} from './types';

export const systemClock: Clock = {
  now: () => Date.now(),
};

/**
 * `Secure` is on for HTTPS deployments. development and test keep it off so
 * localhost over http can still set the cookie.
 */
export function stepUpCookieIsSecure(): boolean {
  const env = process.env.APP_ENV?.trim();
  return env === 'production' || env === 'staging' || env === 'preview';
}

export function stepUpExpiryUnixSeconds(
  iatUnixSeconds: number,
  sessionExpirationUnixSeconds: number | null,
  clock: Clock,
): number {
  void clock.now;
  const cap = iatUnixSeconds + STEP_UP_TTL_SECONDS;
  if (sessionExpirationUnixSeconds === null) {
    return cap;
  }
  return Math.min(cap, sessionExpirationUnixSeconds);
}

export function isStepUpFresh(
  claims: StepUpClaims,
  freshness: StepUpFreshness,
  clock: Clock,
): boolean {
  const now = clock.now();
  if (now >= claims.exp * 1000) {
    return false;
  }

  switch (freshness) {
    case 'standard':
      return true;
    case 'sensitive':
      return now < (claims.iat + SENSITIVE_STEP_UP_TTL_SECONDS) * 1000;
    default: {
      const exhaustive: never = freshness;
      return exhaustive;
    }
  }
}

export function signStepUpCookieValue(
  input: {
    readonly privyDid: string;
    readonly sessionId: string;
    readonly sessionExpiration: number | null;
  },
  clock: Clock,
): { readonly value: string; readonly exp: number } {
  const secret = getStepUpCookieSecret();
  const iat = Math.floor(clock.now() / 1000);
  const exp = stepUpExpiryUnixSeconds(iat, input.sessionExpiration, clock);
  const claims: StepUpClaims = {
    v: 1,
    sub: input.privyDid,
    sid: input.sessionId,
    iat,
    exp,
  };
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  const mac = createHmac('sha256', secret)
    .update(`v1.${payload}`)
    .digest('base64url');
  return { value: `v1.${payload}.${mac}`, exp };
}

export function verifyStepUpCookieValue(
  value: string | undefined,
  binding: { readonly privyDid: string; readonly sessionId: string },
  freshness: StepUpFreshness,
  clock: Clock,
): StepUpVerifyResult {
  let secret: string;
  try {
    secret = getStepUpCookieSecret();
  } catch {
    return { ok: false, reason: 'secret' };
  }

  if (value === undefined || value.length === 0) {
    return { ok: false, reason: 'missing' };
  }

  const parts = value.split('.');
  const version = parts[0];
  const payload = parts[1];
  const mac = parts[2];
  if (
    parts.length !== 3 ||
    version !== 'v1' ||
    payload === undefined ||
    payload.length === 0 ||
    mac === undefined ||
    mac.length === 0
  ) {
    return { ok: false, reason: 'invalid' };
  }

  const expected = createHmac('sha256', secret)
    .update(`v1.${payload}`)
    .digest('base64url');
  if (!macMatches(expected, mac)) {
    return { ok: false, reason: 'invalid' };
  }

  const claims = readClaims(payload);
  if (claims === null) {
    return { ok: false, reason: 'invalid' };
  }

  if (claims.sub !== binding.privyDid || claims.sid !== binding.sessionId) {
    return { ok: false, reason: 'mismatch' };
  }

  if (!isStepUpFresh(claims, freshness, clock)) {
    return { ok: false, reason: 'expired' };
  }

  return { ok: true, claims };
}

export function issueStepUpCookie(session: PrivySession, clock: Clock): string {
  const signed = signStepUpCookieValue(
    {
      privyDid: session.userId,
      sessionId: session.sessionId,
      // The access-token expiration is not the session expiry.
      sessionExpiration: null,
    },
    clock,
  );
  return buildStepUpSetCookieHeader(
    signed.value,
    signed.exp,
    stepUpCookieIsSecure(),
  );
}

export function buildStepUpSetCookieHeader(
  value: string,
  exp: number,
  secure: boolean,
): string {
  const maxAge = Math.min(
    STEP_UP_TTL_SECONDS,
    Math.max(0, exp - Math.floor(Date.now() / 1000)),
  );
  const expires = new Date(exp * 1000).toUTCString();
  return `${STEP_UP_COOKIE}=${value}; Max-Age=${maxAge}; Expires=${expires}; ${cookieFlags(secure)}`;
}

export function buildStepUpClearCookieHeader(): string {
  return `${STEP_UP_COOKIE}=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; ${cookieFlags(stepUpCookieIsSecure())}`;
}

function cookieFlags(secure: boolean): string {
  const secureFlag = secure ? '; Secure' : '';
  return `Path=/; HttpOnly; SameSite=Strict${secureFlag}`;
}

function macMatches(expected: string, actual: string): boolean {
  const expectedBytes = Buffer.from(expected, 'base64url');
  const actualBytes = Buffer.from(actual, 'base64url');
  if (expectedBytes.length !== actualBytes.length) {
    return false;
  }
  return timingSafeEqual(expectedBytes, actualBytes);
}

function readClaims(payload: string): StepUpClaims | null {
  try {
    const json: unknown = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8'),
    );
    if (typeof json !== 'object' || json === null) {
      return null;
    }
    if (!('v' in json) || json.v !== 1) {
      return null;
    }
    if (
      !('sub' in json) ||
      typeof json.sub !== 'string' ||
      json.sub.length === 0
    ) {
      return null;
    }
    if (
      !('sid' in json) ||
      typeof json.sid !== 'string' ||
      json.sid.length === 0
    ) {
      return null;
    }
    if (
      !('iat' in json) ||
      typeof json.iat !== 'number' ||
      !Number.isFinite(json.iat)
    ) {
      return null;
    }
    if (
      !('exp' in json) ||
      typeof json.exp !== 'number' ||
      !Number.isFinite(json.exp)
    ) {
      return null;
    }
    return {
      v: 1,
      sub: json.sub,
      sid: json.sid,
      iat: json.iat,
      exp: json.exp,
    };
  } catch {
    return null;
  }
}
