// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import logger from '@/lib/server/log';
import { safeFetch } from '@/lib/server/safe-fetch';

import type {
  InitEmailStepUpResult,
  PrivySession,
  VerifyEmailStepUpResult,
} from './types';

const PRIVY_API = 'https://api.privy.io';
const PRIVY_HOST = 'api.privy.io';
const PRIVY_DID = /^did:privy:[A-Za-z0-9_-]+$/;
const PUBLIC_ERROR_CODE = /^[A-Za-z0-9_]{1,64}$/;
const SAFE_PRIVY_MESSAGE = /^[A-Za-z0-9][A-Za-z0-9 _.-]{0,120}$/;
const MFA_TIMEOUT_MS = 15_000;

type EmailMfaState =
  | { readonly kind: 'no_login_email' }
  | { readonly kind: 'enroll'; readonly emailAddress: string }
  | { readonly kind: 'challenge' };

type PrivyCallResult = {
  readonly ok: boolean;
  readonly status: number;
};

type PrivyOp = 'get_user' | 'mfa_init' | 'mfa_verify';

type PrivyRouteKind =
  | 'user'
  | 'enroll-init'
  | 'enroll-verify'
  | 'verify-init'
  | 'verify-verify';

/** Path template only — never interpolate the Privy DID into logs. */
function routeTemplate(kind: PrivyRouteKind): string {
  switch (kind) {
    case 'user':
      return '/v1/users/{id}';
    case 'enroll-init':
      return '/v1/users/{id}/mfa/email/enrollment/init';
    case 'enroll-verify':
      return '/v1/users/{id}/mfa/email/enrollment/verify';
    case 'verify-init':
      return '/v1/users/{id}/mfa/email/verification/init';
    case 'verify-verify':
      return '/v1/users/{id}/mfa/email/verification/verify';
  }
}

function privyUserPath(userId: string): string | undefined {
  if (!PRIVY_DID.test(userId)) {
    return undefined;
  }
  return `/v1/users/${userId}`;
}

function sanitizePrivyCode(value: string): string | undefined {
  const trimmed = value.trim();
  if (trimmed.includes('@') || trimmed.includes('eyJ')) {
    return undefined;
  }
  if (PUBLIC_ERROR_CODE.test(trimmed)) {
    return trimmed;
  }
  if (!SAFE_PRIVY_MESSAGE.test(trimmed)) {
    return undefined;
  }
  const snake = trimmed
    .toLowerCase()
    .replace(/[_.-]+/g, ' ')
    .trim()
    .replace(/\s+/g, '_');
  if (!PUBLIC_ERROR_CODE.test(snake)) {
    return undefined;
  }
  return snake;
}

function readPublicErrorCode(json: unknown): string | undefined {
  if (typeof json !== 'object' || json === null || Array.isArray(json)) {
    return undefined;
  }
  const record = json as Record<string, unknown>;
  for (const key of [
    'code',
    'error',
    'error_code',
    'message',
    'error_description',
  ] as const) {
    const value = record[key];
    if (typeof value !== 'string') {
      continue;
    }
    const code = sanitizePrivyCode(value);
    if (code !== undefined) {
      return code;
    }
  }
  return undefined;
}

function readThrownCode(error: unknown): string {
  if (error instanceof Error && error.name === 'AbortError') {
    return 'timeout';
  }
  if (error instanceof Error) {
    if (error.message.includes('host is not allowed')) {
      return 'host_not_allowed';
    }
    if (error.message.includes('https only')) {
      return 'https_only';
    }
  }
  return 'request_failed';
}

function logPrivyFailure(input: {
  readonly op: PrivyOp;
  readonly method: 'GET' | 'POST';
  readonly route: string;
  readonly status: number;
  readonly privyCode: string | undefined;
}): void {
  logger.warn('privy mfa request failed', {
    op: input.op,
    method: input.method,
    route: input.route,
    status: input.status,
    privyCode: input.privyCode,
  });
}

export async function initEmailStepUp(
  session: PrivySession,
): Promise<InitEmailStepUpResult> {
  try {
    const state = await loadEmailMfaState(session);
    if (!state.ok) {
      return { ok: false, code: 'privy_error' };
    }
    if (state.value.kind === 'no_login_email') {
      return { ok: false, code: 'no_login_email' };
    }

    const userPath = privyUserPath(session.userId);
    if (userPath === undefined) {
      logPrivyFailure({
        op: 'mfa_init',
        method: 'POST',
        route: routeTemplate('enroll-init'),
        status: 0,
        privyCode: 'invalid_user_id',
      });
      return { ok: false, code: 'privy_error' };
    }

    const isChallenge = state.value.kind === 'challenge';
    const response = isChallenge
      ? await privyPost(
          session,
          `${userPath}/mfa/email/verification/init`,
          null,
          'mfa_init',
          routeTemplate('verify-init'),
        )
      : await privyPost(
          session,
          `${userPath}/mfa/email/enrollment/init`,
          {
            email_address: state.value.emailAddress,
          },
          'mfa_init',
          routeTemplate('enroll-init'),
        );
    if (!response.ok) {
      return { ok: false, code: 'privy_error' };
    }
    return { ok: true };
  } catch (error) {
    logPrivyFailure({
      op: 'mfa_init',
      method: 'POST',
      route: routeTemplate('enroll-init'),
      status: 0,
      privyCode: readThrownCode(error),
    });
    return { ok: false, code: 'privy_error' };
  }
}

export async function verifyEmailStepUp(
  session: PrivySession,
  code: string,
): Promise<VerifyEmailStepUpResult> {
  try {
    const state = await loadEmailMfaState(session);
    if (!state.ok) {
      return { ok: false, code: 'privy_error' };
    }
    if (state.value.kind === 'no_login_email') {
      return { ok: false, code: 'privy_error' };
    }

    const userPath = privyUserPath(session.userId);
    if (userPath === undefined) {
      logPrivyFailure({
        op: 'mfa_verify',
        method: 'POST',
        route: routeTemplate('enroll-verify'),
        status: 0,
        privyCode: 'invalid_user_id',
      });
      return { ok: false, code: 'privy_error' };
    }

    const isChallenge = state.value.kind === 'challenge';
    const path = isChallenge
      ? `${userPath}/mfa/email/verification/verify`
      : `${userPath}/mfa/email/enrollment/verify`;
    const route = isChallenge
      ? routeTemplate('verify-verify')
      : routeTemplate('enroll-verify');
    const response = await privyPost(
      session,
      path,
      { code },
      'mfa_verify',
      route,
    );
    if (response.status === 400 || response.status === 401) {
      return { ok: false, code: 'invalid_code' };
    }
    if (!response.ok || !hasMfaToken(response.json)) {
      return { ok: false, code: 'privy_error' };
    }
    return { ok: true };
  } catch (error) {
    logPrivyFailure({
      op: 'mfa_verify',
      method: 'POST',
      route: routeTemplate('enroll-verify'),
      status: 0,
      privyCode: readThrownCode(error),
    });
    return { ok: false, code: 'privy_error' };
  }
}

async function loadEmailMfaState(
  session: PrivySession,
): Promise<
  { readonly ok: true; readonly value: EmailMfaState } | { readonly ok: false }
> {
  const userPath = privyUserPath(session.userId);
  if (userPath === undefined) {
    logPrivyFailure({
      op: 'get_user',
      method: 'GET',
      route: routeTemplate('user'),
      status: 0,
      privyCode: 'invalid_user_id',
    });
    return { ok: false };
  }

  const response = await privySend(
    session,
    userPath,
    'GET',
    null,
    'get_user',
    routeTemplate('user'),
  );
  if (!response.ok) {
    return { ok: false };
  }
  const state = readEmailMfaState(response.json);
  if (state === null) {
    logPrivyFailure({
      op: 'get_user',
      method: 'GET',
      route: routeTemplate('user'),
      status: response.status,
      privyCode: 'unreadable_user',
    });
    return { ok: false };
  }
  return { ok: true, value: state };
}

export function readEmailMfaState(payload: unknown): EmailMfaState | null {
  if (typeof payload !== 'object' || payload === null) {
    return null;
  }
  const record = payload as Record<string, unknown>;
  const linkedAccounts = record.linked_accounts;
  if (!Array.isArray(linkedAccounts)) {
    return null;
  }

  const mfaMethods = Array.isArray(record.mfa_methods)
    ? record.mfa_methods
    : [];

  const enrolled = mfaMethods.some((method) => {
    if (typeof method !== 'object' || method === null) {
      return false;
    }
    return (method as Record<string, unknown>).type === 'email';
  });
  if (enrolled) {
    return { kind: 'challenge' };
  }

  for (const account of linkedAccounts) {
    if (typeof account !== 'object' || account === null) {
      continue;
    }
    const row = account as Record<string, unknown>;
    if (row.type === 'email' && typeof row.address === 'string') {
      const emailAddress = row.address.trim();
      if (emailAddress.length > 0) {
        return { kind: 'enroll', emailAddress };
      }
    }
  }

  return { kind: 'no_login_email' };
}

function hasMfaToken(json: unknown): boolean {
  return (
    typeof json === 'object' &&
    json !== null &&
    'token' in json &&
    typeof json.token === 'string' &&
    json.token.length > 0
  );
}

async function privyPost(
  session: PrivySession,
  path: string,
  body: Readonly<Record<string, string>> | null,
  op: PrivyOp,
  route: string,
): Promise<PrivyCallResult & { readonly json: unknown }> {
  return privySend(session, path, 'POST', body, op, route);
}

async function privySend(
  session: PrivySession,
  path: string,
  method: 'GET' | 'POST',
  body: Readonly<Record<string, string>> | null,
  op: PrivyOp,
  route: string,
): Promise<PrivyCallResult & { readonly json: unknown }> {
  const appId = process.env.NEXT_PUBLIC_PRIVY_APP_ID;
  const appSecret = process.env.PRIVY_APP_SECRET;
  if (!appId || !appSecret) {
    logPrivyFailure({
      op,
      method,
      route,
      status: 0,
      privyCode: 'missing_app_credentials',
    });
    return { ok: false, status: 0, json: null };
  }

  const headers: Record<string, string> = {
    Authorization: `Basic ${Buffer.from(`${appId}:${appSecret}`).toString('base64')}`,
    'privy-app-id': appId,
    'privy-user-token': session.accessToken,
    Accept: 'application/json',
  };
  if (body !== null) {
    headers['Content-Type'] = 'application/json';
  }

  try {
    const response = await safeFetch(`${PRIVY_API}${path}`, {
      method,
      headers,
      ...(body === null ? {} : { body: JSON.stringify(body) }),
      allowHosts: [PRIVY_HOST],
      timeoutMs: MFA_TIMEOUT_MS,
    });
    const text = await response.text();
    if (text.length === 0) {
      if (!response.ok) {
        logPrivyFailure({
          op,
          method,
          route,
          status: response.status,
          privyCode: 'empty_body',
        });
      }
      return { ok: response.ok, status: response.status, json: null };
    }
    try {
      const json: unknown = JSON.parse(text);
      if (!response.ok) {
        logPrivyFailure({
          op,
          method,
          route,
          status: response.status,
          privyCode: readPublicErrorCode(json),
        });
      }
      return { ok: response.ok, status: response.status, json };
    } catch {
      logPrivyFailure({
        op,
        method,
        route,
        status: response.status,
        privyCode: 'non_json',
      });
      return { ok: false, status: response.status, json: null };
    }
  } catch (error) {
    logPrivyFailure({
      op,
      method,
      route,
      status: 0,
      privyCode: readThrownCode(error),
    });
    return { ok: false, status: 0, json: null };
  }
}
