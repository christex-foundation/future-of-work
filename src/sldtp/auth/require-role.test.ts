// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { NextApiRequest } from 'next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
});

type UserRow = {
  readonly id: string;
  readonly role: string;
  readonly privyDid: string;
  readonly isBlocked: boolean;
};

type TokenClaims = {
  readonly user_id: string;
  readonly session_id: string;
  readonly expiration: number;
};

const state = vi.hoisted(() => ({
  user: null as UserRow | null,
  claims: null as TokenClaims | null,
  throwVerify: false,
}));

vi.mock('@/lib/privy', () => ({
  privy: {
    utils: () => ({
      auth: () => ({
        verifyAuthToken: async () => {
          if (state.throwVerify) {
            throw new Error('invalid');
          }
          if (state.claims === null) {
            throw new Error('missing');
          }
          return state.claims;
        },
      }),
    }),
  },
}));

vi.mock('@/lib/server/data/privileged-users', () => ({
  findUserForPrivilegedAuth: async () => state.user,
}));

import { signStepUpCookieValue } from './cookie';
import { requireRole } from './require-role';
import {
  SENSITIVE_STEP_UP_TTL_SECONDS,
  STEP_UP_COOKIE,
  STEP_UP_TTL_SECONDS,
} from './types';

const NOW_MS = 1_700_000_000_000;
const VALID_SECRET = 'a'.repeat(32);
const ORIGINAL_SECRET = process.env.STEP_UP_COOKIE_SECRET;

const adminUser: UserRow = {
  id: 'admin-1',
  role: 'GOD',
  privyDid: 'did:privy:admin',
  isBlocked: false,
};

function reqWith(input: {
  readonly token: string | undefined;
  readonly cookie: string | undefined;
}): NextApiRequest {
  return {
    headers:
      input.token === undefined
        ? {}
        : { authorization: `Bearer ${input.token}` },
    cookies:
      input.cookie === undefined ? {} : { [STEP_UP_COOKIE]: input.cookie },
  } as NextApiRequest;
}

function freshCookie(sessionId: string): string {
  return signStepUpCookieValue(
    {
      privyDid: adminUser.privyDid,
      sessionId,
      sessionExpiration: null,
    },
    { now: () => NOW_MS },
  ).value;
}

describe('requireRole', () => {
  beforeEach(() => {
    state.user = null;
    state.claims = null;
    state.throwVerify = false;
    process.env.STEP_UP_COOKIE_SECRET = VALID_SECRET;
    vi.spyOn(Date, 'now').mockReturnValue(NOW_MS);
  });

  afterEach(() => {
    if (ORIGINAL_SECRET === undefined) {
      delete process.env.STEP_UP_COOKIE_SECRET;
    } else {
      process.env.STEP_UP_COOKIE_SECRET = ORIGINAL_SECRET;
    }
    vi.restoreAllMocks();
  });

  const refusesAdminWithoutStepUp = async (): Promise<void> => {
    state.user = adminUser;
    state.claims = {
      user_id: adminUser.privyDid,
      session_id: 'sid-1',
      expiration: NOW_MS / 1000 + 3600,
    };
    const result = await requireRole(
      reqWith({ token: 'valid', cookie: undefined }),
      ['ADMIN'],
    );
    expect(result).toEqual({
      ok: false,
      status: 403,
      body: { error: 'step_up_required' },
    });
  };

  it(
    '[AC:#316/I316-1] refuses an admin action without a step-up cookie',
    refusesAdminWithoutStepUp,
  );
  it(
    '[AC:#127/S5] refuses an admin action without a step-up cookie',
    refusesAdminWithoutStepUp,
  );

  const allowsAdminAfterFreshStepUp = async (): Promise<void> => {
    state.user = adminUser;
    state.claims = {
      user_id: adminUser.privyDid,
      session_id: 'sid-1',
      expiration: NOW_MS / 1000 + 3600,
    };
    const result = await requireRole(
      reqWith({ token: 'valid', cookie: freshCookie('sid-1') }),
      ['ADMIN'],
    );
    expect(result).toMatchObject({
      ok: true,
      user: { id: adminUser.id, role: 'GOD' },
    });
  };

  it(
    '[AC:#316/I316-2] allows an admin action after a fresh step-up',
    allowsAdminAfterFreshStepUp,
  );
  it(
    '[AC:#127/S5] allows an admin action after a fresh step-up',
    allowsAdminAfterFreshStepUp,
  );

  const refusesAfterEightHourWindow = async (): Promise<void> => {
    state.user = adminUser;
    state.claims = {
      user_id: adminUser.privyDid,
      session_id: 'sid-1',
      expiration: NOW_MS / 1000 + 3600,
    };
    const cookie = freshCookie('sid-1');
    const fresh = await requireRole(reqWith({ token: 'valid', cookie }), [
      'ADMIN',
    ]);
    expect(fresh.ok).toBe(true);

    vi.spyOn(Date, 'now').mockReturnValue(NOW_MS + STEP_UP_TTL_SECONDS * 1000);
    const stale = await requireRole(reqWith({ token: 'valid', cookie }), [
      'ADMIN',
    ]);
    expect(stale).toEqual({
      ok: false,
      status: 403,
      body: { error: 'step_up_required' },
    });
  };

  it(
    '[AC:#316/I316-3] refuses again after the 8 hour window',
    refusesAfterEightHourWindow,
  );
  it(
    '[AC:#127/S5] refuses again after the 8 hour window',
    refusesAfterEightHourWindow,
  );

  const allowsStandard1msBeforeEightHours = async (): Promise<void> => {
    state.user = adminUser;
    state.claims = {
      user_id: adminUser.privyDid,
      session_id: 'sid-1',
      expiration: NOW_MS / 1000 + 3600,
    };
    const cookie = freshCookie('sid-1');
    vi.spyOn(Date, 'now').mockReturnValue(
      NOW_MS + STEP_UP_TTL_SECONDS * 1000 - 1,
    );
    const result = await requireRole(reqWith({ token: 'valid', cookie }), [
      'ADMIN',
    ]);
    expect(result.ok).toBe(true);
  };

  it(
    '[AC:#316/I316-3] allows a standard action 1ms before 8 hours',
    allowsStandard1msBeforeEightHours,
  );
  it(
    '[AC:#127/S5] allows a standard action 1ms before 8 hours',
    allowsStandard1msBeforeEightHours,
  );

  const refusesSensitiveAfterFifteenMinutes = async (): Promise<void> => {
    state.user = adminUser;
    state.claims = {
      user_id: adminUser.privyDid,
      session_id: 'sid-1',
      expiration: NOW_MS / 1000 + 3600,
    };
    const cookie = freshCookie('sid-1');
    vi.spyOn(Date, 'now').mockReturnValue(NOW_MS + 15 * 60 * 1000);
    const result = await requireRole(
      reqWith({ token: 'valid', cookie }),
      ['ADMIN'],
      'sensitive',
    );
    expect(result).toEqual({
      ok: false,
      status: 403,
      body: { error: 'step_up_required' },
    });
  };

  it(
    '[AC:#316/I316-3] refuses a sensitive action after 15 minutes',
    refusesSensitiveAfterFifteenMinutes,
  );
  it(
    '[AC:#127/S5] refuses a sensitive action after 15 minutes',
    refusesSensitiveAfterFifteenMinutes,
  );

  const allowsSensitive1msBeforeFifteenMinutes = async (): Promise<void> => {
    state.user = adminUser;
    state.claims = {
      user_id: adminUser.privyDid,
      session_id: 'sid-1',
      expiration: NOW_MS / 1000 + 3600,
    };
    const cookie = freshCookie('sid-1');
    vi.spyOn(Date, 'now').mockReturnValue(
      NOW_MS + SENSITIVE_STEP_UP_TTL_SECONDS * 1000 - 1,
    );
    const result = await requireRole(
      reqWith({ token: 'valid', cookie }),
      ['ADMIN'],
      'sensitive',
    );
    expect(result.ok).toBe(true);
  };

  it(
    '[AC:#316/I316-3] allows a sensitive action 1ms before 15 minutes',
    allowsSensitive1msBeforeFifteenMinutes,
  );
  it(
    '[AC:#127/S5] allows a sensitive action 1ms before 15 minutes',
    allowsSensitive1msBeforeFifteenMinutes,
  );

  const learnerForbiddenWithFreshCookie = async (): Promise<void> => {
    state.user = {
      id: 'user-1',
      role: 'USER',
      privyDid: 'did:privy:learner',
      isBlocked: false,
    };
    state.claims = {
      user_id: 'did:privy:learner',
      session_id: 'sid-1',
      expiration: NOW_MS / 1000 + 3600,
    };
    const cookie = signStepUpCookieValue(
      {
        privyDid: 'did:privy:learner',
        sessionId: 'sid-1',
        sessionExpiration: null,
      },
      { now: () => NOW_MS },
    ).value;
    const result = await requireRole(reqWith({ token: 'valid', cookie }), [
      'ADMIN',
    ]);
    expect(result).toEqual({
      ok: false,
      status: 403,
      body: { error: 'forbidden' },
    });
  };

  it(
    '[AC:#316/I316-4] returns 403 for a learner even with a fresh cookie',
    learnerForbiddenWithFreshCookie,
  );
  it(
    '[AC:#127/S5] returns 403 for a learner even with a fresh cookie',
    learnerForbiddenWithFreshCookie,
  );

  const businessForbiddenWithFreshCookie = async (): Promise<void> => {
    state.user = {
      id: 'biz-1',
      role: 'USER',
      privyDid: 'did:privy:biz',
      isBlocked: false,
    };
    state.claims = {
      user_id: 'did:privy:biz',
      session_id: 'sid-1',
      expiration: NOW_MS / 1000 + 3600,
    };
    const cookie = signStepUpCookieValue(
      {
        privyDid: 'did:privy:biz',
        sessionId: 'sid-1',
        sessionExpiration: null,
      },
      { now: () => NOW_MS },
    ).value;
    const result = await requireRole(reqWith({ token: 'valid', cookie }), [
      'ADMIN',
    ]);
    expect(result).toEqual({
      ok: false,
      status: 403,
      body: { error: 'forbidden' },
    });
  };

  it(
    '[AC:#316/I316-4] returns 403 for a business member even with a fresh cookie',
    businessForbiddenWithFreshCookie,
  );
  it(
    '[AC:#127/S5] returns 403 for a business member even with a fresh cookie',
    businessForbiddenWithFreshCookie,
  );

  it('[AC:#127/S5] accepts ADMIN through the same map as GOD', async () => {
    state.user = {
      id: 'admin-2',
      role: 'ADMIN',
      privyDid: 'did:privy:admin2',
      isBlocked: false,
    };
    state.claims = {
      user_id: 'did:privy:admin2',
      session_id: 'sid-1',
      expiration: NOW_MS / 1000 + 3600,
    };
    const cookie = signStepUpCookieValue(
      {
        privyDid: 'did:privy:admin2',
        sessionId: 'sid-1',
        sessionExpiration: null,
      },
      { now: () => NOW_MS },
    ).value;
    const result = await requireRole(reqWith({ token: 'valid', cookie }), [
      'ADMIN',
    ]);
    expect(result.ok).toBe(true);
  });

  it('[AC:#127/S5] returns 401 when the token is missing', async () => {
    const result = await requireRole(
      reqWith({ token: undefined, cookie: undefined }),
      ['ADMIN'],
    );
    expect(result).toEqual({
      ok: false,
      status: 401,
      body: { error: 'unauthorized' },
    });
  });
});
