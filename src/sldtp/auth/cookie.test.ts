// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  buildStepUpClearCookieHeader,
  buildStepUpSetCookieHeader,
  isStepUpFresh,
  signStepUpCookieValue,
  stepUpCookieIsSecure,
  stepUpExpiryUnixSeconds,
  systemClock,
  verifyStepUpCookieValue,
} from './cookie';
import { getStepUpCookieSecret } from './secret';
import type { Clock, StepUpClaims } from './types';

const ORIGINAL_SECRET = process.env.STEP_UP_COOKIE_SECRET;
const ORIGINAL_APP_ENV = process.env.APP_ENV;
const VALID_SECRET = 'a'.repeat(32);
const EIGHT_HOURS = 8 * 60 * 60;
const FIFTEEN_MINUTES = 15 * 60;

afterEach(() => {
  if (ORIGINAL_SECRET === undefined) {
    delete process.env.STEP_UP_COOKIE_SECRET;
  } else {
    process.env.STEP_UP_COOKIE_SECRET = ORIGINAL_SECRET;
  }
  if (ORIGINAL_APP_ENV === undefined) {
    delete process.env.APP_ENV;
  } else {
    process.env.APP_ENV = ORIGINAL_APP_ENV;
  }
});

function clockAt(ms: number): Clock {
  return { now: () => ms };
}

function claimsAt(iat: number, exp: number): StepUpClaims {
  return { v: 1, sub: 'did:privy:user', sid: 'session-1', iat, exp };
}

function useValidSecret(): void {
  process.env.STEP_UP_COOKIE_SECRET = VALID_SECRET;
}

describe('stepUpExpiryUnixSeconds', () => {
  it('is iat plus 8 hours when the session expiry is unknown', () => {
    const iat = 1_700_000_000;
    expect(stepUpExpiryUnixSeconds(iat, null, clockAt(iat * 1000))).toBe(
      iat + EIGHT_HOURS,
    );
  });

  it('caps at 8 hours when the session expiry is later', () => {
    const iat = 1_700_000_000;
    expect(
      stepUpExpiryUnixSeconds(iat, iat + EIGHT_HOURS + 60, clockAt(0)),
    ).toBe(iat + EIGHT_HOURS);
  });

  it('caps at the session expiry when that is sooner than 8 hours', () => {
    const iat = 1_700_000_000;
    const sessionExpiry = iat + 60 * 60;
    expect(stepUpExpiryUnixSeconds(iat, sessionExpiry, clockAt(0))).toBe(
      sessionExpiry,
    );
  });
});

describe('isStepUpFresh', () => {
  const trueJustBeforeEightHours = (): void => {
    const iat = 1_700_000_000;
    const exp = iat + EIGHT_HOURS;
    const claims = claimsAt(iat, exp);

    expect(isStepUpFresh(claims, 'standard', clockAt(exp * 1000 - 1))).toBe(
      true,
    );
    expect(isStepUpFresh(claims, 'standard', clockAt(exp * 1000))).toBe(false);
  };

  it(
    '[AC:#316/I316-3] is true just before 8 hours and false at 8 hours',
    trueJustBeforeEightHours,
  );
  it(
    '[AC:#127/S5] is true just before 8 hours and false at 8 hours',
    trueJustBeforeEightHours,
  );

  const fifteenMinuteCheckOnlyForSensitive = (): void => {
    const iat = 1_700_000_000;
    const exp = iat + EIGHT_HOURS;
    const claims = claimsAt(iat, exp);
    const sensitiveDeadline = (iat + FIFTEEN_MINUTES) * 1000;

    expect(
      isStepUpFresh(claims, 'sensitive', clockAt(sensitiveDeadline - 1)),
    ).toBe(true);
    expect(isStepUpFresh(claims, 'sensitive', clockAt(sensitiveDeadline))).toBe(
      false,
    );
    expect(isStepUpFresh(claims, 'standard', clockAt(sensitiveDeadline))).toBe(
      true,
    );
  };

  it(
    '[AC:#316/I316-3] applies the 15 minute check only to sensitive freshness',
    fifteenMinuteCheckOnlyForSensitive,
  );
  it(
    '[AC:#127/S5] applies the 15 minute check only to sensitive freshness',
    fifteenMinuteCheckOnlyForSensitive,
  );
});

describe('verifyStepUpCookieValue', () => {
  const binding = { privyDid: 'did:privy:user', sessionId: 'session-1' };
  const issuedAtMs = 1_700_000_000_000;

  it('rejects a missing value, a tampered value, and a bad mac', () => {
    useValidSecret();
    const clock = clockAt(issuedAtMs);
    expect(
      verifyStepUpCookieValue(undefined, binding, 'standard', clock),
    ).toEqual({ ok: false, reason: 'missing' });
    expect(
      verifyStepUpCookieValue('tampered', binding, 'standard', clock),
    ).toEqual({ ok: false, reason: 'invalid' });

    const signed = signStepUpCookieValue(
      {
        privyDid: binding.privyDid,
        sessionId: binding.sessionId,
        sessionExpiration: null,
      },
      clock,
    );
    const mac = signed.value.split('.')[2] ?? '';
    const flipped = `${mac.slice(0, -1)}${mac.endsWith('a') ? 'b' : 'a'}`;
    const badMac = signed.value.replace(`.${mac}`, `.${flipped}`);
    expect(verifyStepUpCookieValue(badMac, binding, 'standard', clock)).toEqual(
      { ok: false, reason: 'invalid' },
    );
  });

  it('rejects a sub or sid mismatch', () => {
    useValidSecret();
    const clock = clockAt(issuedAtMs);
    const signed = signStepUpCookieValue(
      {
        privyDid: binding.privyDid,
        sessionId: binding.sessionId,
        sessionExpiration: null,
      },
      clock,
    );

    expect(
      verifyStepUpCookieValue(
        signed.value,
        { privyDid: 'did:privy:other', sessionId: binding.sessionId },
        'standard',
        clock,
      ),
    ).toEqual({ ok: false, reason: 'mismatch' });
    expect(
      verifyStepUpCookieValue(
        signed.value,
        { privyDid: binding.privyDid, sessionId: 'other-session' },
        'standard',
        clock,
      ),
    ).toEqual({ ok: false, reason: 'mismatch' });
  });

  const rejectsAfterClockPassesExp = (): void => {
    useValidSecret();
    let now = issuedAtMs;
    const clock = { now: () => now };
    const signed = signStepUpCookieValue(
      {
        privyDid: binding.privyDid,
        sessionId: binding.sessionId,
        sessionExpiration: null,
      },
      clock,
    );

    expect(
      verifyStepUpCookieValue(signed.value, binding, 'standard', clock).ok,
    ).toBe(true);

    now = issuedAtMs + EIGHT_HOURS * 1000;
    expect(
      verifyStepUpCookieValue(signed.value, binding, 'standard', clock),
    ).toEqual({ ok: false, reason: 'expired' });
  };

  it(
    '[AC:#316/I316-3] rejects a previously valid value after the clock passes exp',
    rejectsAfterClockPassesExp,
  );
  it(
    '[AC:#127/S5] rejects a previously valid value after the clock passes exp',
    rejectsAfterClockPassesExp,
  );
});

describe('issue then verify with fake timers', () => {
  const binding = { privyDid: 'did:privy:user', sessionId: 'session-1' };
  const issuedAtMs = 1_700_000_000_000;

  afterEach(() => {
    vi.useRealTimers();
  });

  function issueNow(): string {
    return signStepUpCookieValue(
      {
        privyDid: binding.privyDid,
        sessionId: binding.sessionId,
        sessionExpiration: null,
      },
      systemClock,
    ).value;
  }

  const valid1msBeforeEightHours = (): void => {
    useValidSecret();
    vi.useFakeTimers();
    vi.setSystemTime(issuedAtMs);
    const value = issueNow();

    vi.setSystemTime(issuedAtMs + EIGHT_HOURS * 1000 - 1);
    expect(
      verifyStepUpCookieValue(value, binding, 'standard', systemClock).ok,
    ).toBe(true);

    vi.setSystemTime(issuedAtMs + EIGHT_HOURS * 1000);
    expect(
      verifyStepUpCookieValue(value, binding, 'standard', systemClock),
    ).toEqual({ ok: false, reason: 'expired' });
  };

  it(
    '[AC:#316/I316-3] a cookie issued then verified is valid 1ms before 8h and expired at 8h',
    valid1msBeforeEightHours,
  );
  it(
    '[AC:#127/S5] a cookie issued then verified is valid 1ms before 8h and expired at 8h',
    valid1msBeforeEightHours,
  );

  const valid1msBeforeFifteenMinutesSensitive = (): void => {
    useValidSecret();
    vi.useFakeTimers();
    vi.setSystemTime(issuedAtMs);
    const value = issueNow();

    vi.setSystemTime(issuedAtMs + FIFTEEN_MINUTES * 1000 - 1);
    expect(
      verifyStepUpCookieValue(value, binding, 'sensitive', systemClock).ok,
    ).toBe(true);
    expect(
      verifyStepUpCookieValue(value, binding, 'standard', systemClock).ok,
    ).toBe(true);

    vi.setSystemTime(issuedAtMs + FIFTEEN_MINUTES * 1000);
    expect(
      verifyStepUpCookieValue(value, binding, 'sensitive', systemClock),
    ).toEqual({ ok: false, reason: 'expired' });
    expect(
      verifyStepUpCookieValue(value, binding, 'standard', systemClock).ok,
    ).toBe(true);
  };

  it(
    '[AC:#316/I316-3] a cookie issued then verified is valid 1ms before 15m for sensitive and expired at 15m',
    valid1msBeforeFifteenMinutesSensitive,
  );
  it(
    '[AC:#127/S5] a cookie issued then verified is valid 1ms before 15m for sensitive and expired at 15m',
    valid1msBeforeFifteenMinutesSensitive,
  );

  const verifyDoesNotSlideWindow = (): void => {
    useValidSecret();
    vi.useFakeTimers();
    vi.setSystemTime(issuedAtMs);
    const original = issueNow();

    vi.setSystemTime(issuedAtMs + 10 * 60 * 1000);
    expect(
      verifyStepUpCookieValue(original, binding, 'sensitive', systemClock).ok,
    ).toBe(true);

    vi.setSystemTime(issuedAtMs + FIFTEEN_MINUTES * 1000);
    expect(
      verifyStepUpCookieValue(original, binding, 'sensitive', systemClock),
    ).toEqual({ ok: false, reason: 'expired' });
    expect(
      verifyStepUpCookieValue(original, binding, 'standard', systemClock).ok,
    ).toBe(true);

    const reissued = issueNow();
    expect(
      verifyStepUpCookieValue(reissued, binding, 'sensitive', systemClock).ok,
    ).toBe(true);

    vi.setSystemTime(issuedAtMs + EIGHT_HOURS * 1000);
    expect(
      verifyStepUpCookieValue(original, binding, 'standard', systemClock),
    ).toEqual({ ok: false, reason: 'expired' });
    expect(
      verifyStepUpCookieValue(reissued, binding, 'standard', systemClock).ok,
    ).toBe(true);

    vi.setSystemTime(issuedAtMs + FIFTEEN_MINUTES * 1000 + EIGHT_HOURS * 1000);
    expect(
      verifyStepUpCookieValue(reissued, binding, 'standard', systemClock),
    ).toEqual({ ok: false, reason: 'expired' });
  };

  it(
    '[AC:#316/I316-3] verify does not slide the 15m window; a new issue resets iat; the original cookie still dies at 8h',
    verifyDoesNotSlideWindow,
  );
  it(
    '[AC:#127/S5] verify does not slide the 15m window; a new issue resets iat; the original cookie still dies at 8h',
    verifyDoesNotSlideWindow,
  );
});

describe('getStepUpCookieSecret', () => {
  it('throws when the secret is missing, empty, or shorter than 32 bytes', () => {
    delete process.env.STEP_UP_COOKIE_SECRET;
    expect(() => getStepUpCookieSecret()).toThrow();

    process.env.STEP_UP_COOKIE_SECRET = '';
    expect(() => getStepUpCookieSecret()).toThrow();

    process.env.STEP_UP_COOKIE_SECRET = 'a'.repeat(31);
    expect(() => getStepUpCookieSecret()).toThrow();
    expect(() =>
      signStepUpCookieValue(
        {
          privyDid: 'did:privy:user',
          sessionId: 'session-1',
          sessionExpiration: null,
        },
        clockAt(0),
      ),
    ).toThrow();
    expect(
      verifyStepUpCookieValue(
        'v1.payload.mac',
        { privyDid: 'did:privy:user', sessionId: 'session-1' },
        'standard',
        clockAt(0),
      ),
    ).toEqual({ ok: false, reason: 'secret' });
  });

  it('accepts a secret of 32 bytes', () => {
    useValidSecret();
    expect(getStepUpCookieSecret()).toBe(VALID_SECRET);
  });
});

describe('signStepUpCookieValue', () => {
  it('stores exp at iat plus 8 hours when the session expiry is null', () => {
    useValidSecret();
    const issuedAtMs = 1_700_000_000_000;
    const signed = signStepUpCookieValue(
      {
        privyDid: 'did:privy:user',
        sessionId: 'session-1',
        sessionExpiration: null,
      },
      clockAt(issuedAtMs),
    );
    const payload = signed.value.split('.')[1];
    expect(payload).toBeDefined();
    const json: unknown = JSON.parse(
      Buffer.from(payload ?? '', 'base64url').toString('utf8'),
    );
    expect(json).toMatchObject({
      exp: Math.floor(issuedAtMs / 1000) + EIGHT_HOURS,
    });
    expect(signed.exp).toBe(Math.floor(issuedAtMs / 1000) + EIGHT_HOURS);
  });
});

describe('buildStepUpSetCookieHeader', () => {
  it('sets HttpOnly and SameSite=Strict, and Secure only when asked', () => {
    const exp = Math.floor(Date.now() / 1000) + 60;
    const secure = buildStepUpSetCookieHeader('v1.a.b', exp, true);
    const plain = buildStepUpSetCookieHeader('v1.a.b', exp, false);

    expect(secure).toContain('HttpOnly');
    expect(secure).toContain('SameSite=Strict');
    expect(secure).toContain('Secure');
    expect(plain).toContain('HttpOnly');
    expect(plain).toContain('SameSite=Strict');
    expect(plain).not.toContain('Secure');
  });
});

describe('stepUpCookieIsSecure', () => {
  it('sets Secure from APP_ENV, not from the request protocol', () => {
    process.env.APP_ENV = 'production';
    expect(stepUpCookieIsSecure()).toBe(true);
    expect(buildStepUpClearCookieHeader()).toContain('Secure');

    process.env.APP_ENV = 'staging';
    expect(stepUpCookieIsSecure()).toBe(true);

    process.env.APP_ENV = 'preview';
    expect(stepUpCookieIsSecure()).toBe(true);

    process.env.APP_ENV = 'development';
    expect(stepUpCookieIsSecure()).toBe(false);
    expect(buildStepUpClearCookieHeader()).not.toContain('Secure');

    process.env.APP_ENV = 'test';
    expect(stepUpCookieIsSecure()).toBe(false);
  });
});
