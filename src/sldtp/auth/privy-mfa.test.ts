// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
});

const mocks = vi.hoisted(() => ({
  safeFetch: vi.fn(),
  logger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('@/lib/server/safe-fetch', () => ({
  safeFetch: (...args: unknown[]) => mocks.safeFetch(...args),
}));

vi.mock('@/lib/server/log', () => ({
  default: mocks.logger,
}));

import {
  initEmailStepUp,
  readEmailMfaState,
  verifyEmailStepUp,
} from './privy-mfa';
import type { PrivySession } from './types';

const ORIGINAL_APP_ID = process.env.NEXT_PUBLIC_PRIVY_APP_ID;
const ORIGINAL_APP_SECRET = process.env.PRIVY_APP_SECRET;

const session: PrivySession = {
  userId: 'did:privy:admin1',
  sessionId: 'sid-1',
  expiration: 1_999_999_999,
  accessToken: 'user-access-token',
};

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

beforeEach(() => {
  mocks.safeFetch.mockReset();
  mocks.logger.warn.mockReset();
  process.env.NEXT_PUBLIC_PRIVY_APP_ID = 'test-app-id';
  process.env.PRIVY_APP_SECRET = 'test-app-secret';
});

afterEach(() => {
  if (ORIGINAL_APP_ID === undefined) {
    delete process.env.NEXT_PUBLIC_PRIVY_APP_ID;
  } else {
    process.env.NEXT_PUBLIC_PRIVY_APP_ID = ORIGINAL_APP_ID;
  }
  if (ORIGINAL_APP_SECRET === undefined) {
    delete process.env.PRIVY_APP_SECRET;
  } else {
    process.env.PRIVY_APP_SECRET = ORIGINAL_APP_SECRET;
  }
});

describe('readEmailMfaState', () => {
  it('[AC:#316/I316-2] treats a missing mfa_methods array as not enrolled', () => {
    expect(
      readEmailMfaState({
        linked_accounts: [{ type: 'email', address: 'qa@example.com' }],
      }),
    ).toEqual({ kind: 'enroll', emailAddress: 'qa@example.com' });
  });

  it('returns no_login_email when no email account is linked', () => {
    expect(
      readEmailMfaState({
        linked_accounts: [],
        mfa_methods: [],
      }),
    ).toEqual({ kind: 'no_login_email' });
  });
});

function userPayload(enrolled: boolean): unknown {
  return {
    linked_accounts: [{ type: 'email', address: 'qa@example.com' }],
    ...(enrolled ? { mfa_methods: [{ type: 'email' }] } : {}),
  };
}

describe('initEmailStepUp', () => {
  it('[AC:#316/I316-2] does not percent-encode the colon in the Privy DID', async () => {
    mocks.safeFetch
      .mockResolvedValueOnce(jsonResponse(200, userPayload(false)))
      .mockResolvedValueOnce(jsonResponse(200, { success: true }));

    const result = await initEmailStepUp(session);

    expect(result).toEqual({ ok: true });
    const urls = mocks.safeFetch.mock.calls.map((call) => String(call[0]));
    expect(urls[0]).toContain('/v1/users/did:privy:admin1');
    expect(urls[0]).not.toContain('did%3Aprivy%3A');
    expect(urls[1]).toContain(
      '/v1/users/did:privy:admin1/mfa/email/enrollment/init',
    );
  });

  it('[AC:#316/I316-2] POSTs enrollment/init with email_address when MFA is not enrolled', async () => {
    mocks.safeFetch
      .mockResolvedValueOnce(jsonResponse(200, userPayload(false)))
      .mockResolvedValueOnce(jsonResponse(200, { success: true }));

    await expect(initEmailStepUp(session)).resolves.toEqual({ ok: true });

    const getUser = mocks.safeFetch.mock.calls[0];
    const enroll = mocks.safeFetch.mock.calls[1];
    expect(getUser?.[1]).toMatchObject({ method: 'GET' });
    expect(enroll?.[0]).toBe(
      'https://api.privy.io/v1/users/did:privy:admin1/mfa/email/enrollment/init',
    );
    expect(enroll?.[1]).toMatchObject({
      method: 'POST',
      body: JSON.stringify({ email_address: 'qa@example.com' }),
    });
  });

  it('[AC:#316/I316-2] POSTs verification/init with no body when email MFA is enrolled', async () => {
    mocks.safeFetch
      .mockResolvedValueOnce(jsonResponse(200, userPayload(true)))
      .mockResolvedValueOnce(jsonResponse(200, { success: true }));

    await expect(initEmailStepUp(session)).resolves.toEqual({ ok: true });

    const challenge = mocks.safeFetch.mock.calls[1];
    expect(challenge?.[0]).toBe(
      'https://api.privy.io/v1/users/did:privy:admin1/mfa/email/verification/init',
    );
    expect(challenge?.[1]).toMatchObject({ method: 'POST' });
    expect(challenge?.[1]).not.toHaveProperty('body');
  });

  it('[AC:#316/I316-2] maps Privy 405 on enrollment/init to privy_error and logs status', async () => {
    mocks.safeFetch
      .mockResolvedValueOnce(jsonResponse(200, userPayload(false)))
      .mockResolvedValueOnce(
        jsonResponse(405, { error: 'Method Not Allowed' }),
      );

    const result = await initEmailStepUp(session);

    expect(result).toEqual({ ok: false, code: 'privy_error' });
    expect(mocks.logger.warn).toHaveBeenCalledWith('privy mfa request failed', {
      op: 'mfa_init',
      method: 'POST',
      route: '/v1/users/{id}/mfa/email/enrollment/init',
      status: 405,
      privyCode: 'method_not_allowed',
    });
  });

  it('[AC:#316/I316-2] logs a sanitized Privy 403 on enrollment/init without tokens or emails', async () => {
    mocks.safeFetch
      .mockResolvedValueOnce(jsonResponse(200, userPayload(false)))
      .mockResolvedValueOnce(
        jsonResponse(403, {
          error: 'The MFA method is not enabled for the app.',
        }),
      );

    const result = await initEmailStepUp(session);

    expect(result).toEqual({ ok: false, code: 'privy_error' });
    expect(mocks.logger.warn).toHaveBeenCalledWith('privy mfa request failed', {
      op: 'mfa_init',
      method: 'POST',
      route: '/v1/users/{id}/mfa/email/enrollment/init',
      status: 403,
      privyCode: 'the_mfa_method_is_not_enabled_for_the_app',
    });
    const logged = JSON.stringify(mocks.logger.warn.mock.calls);
    expect(logged).not.toContain('user-access-token');
    expect(logged).not.toContain('test-app-secret');
    expect(logged).not.toMatch(/@/);
  });

  it('[AC:#316/I316-2] logs Privy HTTP status and code without tokens or emails', async () => {
    mocks.safeFetch.mockResolvedValueOnce(
      jsonResponse(403, { code: 'mfa_not_enabled' }),
    );

    const result = await initEmailStepUp(session);

    expect(result).toEqual({ ok: false, code: 'privy_error' });
    expect(mocks.logger.warn).toHaveBeenCalledWith('privy mfa request failed', {
      op: 'get_user',
      method: 'GET',
      route: '/v1/users/{id}',
      status: 403,
      privyCode: 'mfa_not_enabled',
    });
    const logged = JSON.stringify(mocks.logger.warn.mock.calls);
    expect(logged).not.toContain('user-access-token');
    expect(logged).not.toContain('test-app-secret');
    expect(logged).not.toMatch(/@/);
  });

  it('logs missing_app_credentials without secrets when Privy env is unset', async () => {
    delete process.env.NEXT_PUBLIC_PRIVY_APP_ID;
    delete process.env.PRIVY_APP_SECRET;

    const result = await initEmailStepUp(session);

    expect(result).toEqual({ ok: false, code: 'privy_error' });
    expect(mocks.safeFetch).not.toHaveBeenCalled();
    expect(mocks.logger.warn).toHaveBeenCalledWith('privy mfa request failed', {
      op: 'get_user',
      method: 'GET',
      route: '/v1/users/{id}',
      status: 0,
      privyCode: 'missing_app_credentials',
    });
  });
});

describe('verifyEmailStepUp', () => {
  it('[AC:#316/I316-2] POSTs enrollment/verify with the 6-digit code when not enrolled', async () => {
    mocks.safeFetch
      .mockResolvedValueOnce(jsonResponse(200, userPayload(false)))
      .mockResolvedValueOnce(jsonResponse(200, { token: 'mfa-token' }));

    await expect(verifyEmailStepUp(session, '123456')).resolves.toEqual({
      ok: true,
    });

    const verify = mocks.safeFetch.mock.calls[1];
    expect(verify?.[0]).toBe(
      'https://api.privy.io/v1/users/did:privy:admin1/mfa/email/enrollment/verify',
    );
    expect(verify?.[1]).toMatchObject({
      method: 'POST',
      body: JSON.stringify({ code: '123456' }),
    });
  });

  it('[AC:#316/I316-2] POSTs verification/verify when email MFA is enrolled', async () => {
    mocks.safeFetch
      .mockResolvedValueOnce(jsonResponse(200, userPayload(true)))
      .mockResolvedValueOnce(jsonResponse(200, { token: 'mfa-token' }));

    await expect(verifyEmailStepUp(session, '654321')).resolves.toEqual({
      ok: true,
    });

    const verify = mocks.safeFetch.mock.calls[1];
    expect(verify?.[0]).toBe(
      'https://api.privy.io/v1/users/did:privy:admin1/mfa/email/verification/verify',
    );
    expect(verify?.[1]).toMatchObject({
      method: 'POST',
      body: JSON.stringify({ code: '654321' }),
    });
  });

  it('maps Privy 400 on verify to invalid_code', async () => {
    mocks.safeFetch
      .mockResolvedValueOnce(jsonResponse(200, userPayload(false)))
      .mockResolvedValueOnce(jsonResponse(400, { code: 'invalid_code' }));

    await expect(verifyEmailStepUp(session, '000000')).resolves.toEqual({
      ok: false,
      code: 'invalid_code',
    });
  });

  it('maps a 200 without an MFA token to privy_error', async () => {
    mocks.safeFetch
      .mockResolvedValueOnce(jsonResponse(200, userPayload(false)))
      .mockResolvedValueOnce(jsonResponse(200, { success: true }));

    await expect(verifyEmailStepUp(session, '123456')).resolves.toEqual({
      ok: false,
      code: 'privy_error',
    });
  });
});
