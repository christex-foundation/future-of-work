import {
  type InitEmailStepUpResult,
  type PrivySession,
  type VerifyEmailStepUpResult,
} from './types';

const PRIVY_API = 'https://api.privy.io';

type EmailMfaState =
  | { readonly kind: 'no_login_email' }
  | { readonly kind: 'enroll'; readonly emailAddress: string }
  | { readonly kind: 'challenge' };

type PrivyCallResult = {
  readonly ok: boolean;
  readonly status: number;
};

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

    const userPath = `/v1/users/${encodeURIComponent(session.userId)}`;
    const response =
      state.value.kind === 'challenge'
        ? await privyPost(
            session,
            `${userPath}/mfa/email/verification/init`,
            {},
          )
        : await privyPost(session, `${userPath}/mfa/email/enrollment/init`, {
            email_address: state.value.emailAddress,
          });
    if (!response.ok) {
      return { ok: false, code: 'privy_error' };
    }
    return { ok: true };
  } catch {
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

    const userPath = `/v1/users/${encodeURIComponent(session.userId)}`;
    const path =
      state.value.kind === 'challenge'
        ? `${userPath}/mfa/email/verification/verify`
        : `${userPath}/mfa/email/enrollment/verify`;
    const response = await privyPost(session, path, { code });
    if (response.status === 400 || response.status === 401) {
      return { ok: false, code: 'invalid_code' };
    }
    if (!response.ok) {
      return { ok: false, code: 'privy_error' };
    }
    return { ok: true };
  } catch {
    return { ok: false, code: 'privy_error' };
  }
}

async function loadEmailMfaState(
  session: PrivySession,
): Promise<
  { readonly ok: true; readonly value: EmailMfaState } | { readonly ok: false }
> {
  const response = await privySend(
    session,
    `/v1/users/${encodeURIComponent(session.userId)}`,
    null,
  );
  if (!response.ok) {
    return { ok: false };
  }
  const state = readEmailMfaState(response.json);
  if (state === null) {
    return { ok: false };
  }
  return { ok: true, value: state };
}

function readEmailMfaState(payload: unknown): EmailMfaState | null {
  if (typeof payload !== 'object' || payload === null) {
    return null;
  }
  const record = payload as Record<string, unknown>;
  if (
    !Array.isArray(record.linked_accounts) ||
    !Array.isArray(record.mfa_methods)
  ) {
    return null;
  }

  const enrolled = record.mfa_methods.some((method) => {
    if (typeof method !== 'object' || method === null) {
      return false;
    }
    return (method as Record<string, unknown>).type === 'email';
  });
  if (enrolled) {
    return { kind: 'challenge' };
  }

  for (const account of record.linked_accounts) {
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

async function privyPost(
  session: PrivySession,
  path: string,
  body: Readonly<Record<string, string>>,
): Promise<PrivyCallResult> {
  const response = await privySend(session, path, body);
  return { ok: response.ok, status: response.status };
}

async function privySend(
  session: PrivySession,
  path: string,
  body: Readonly<Record<string, string>> | null,
): Promise<PrivyCallResult & { readonly json: unknown }> {
  const appId = process.env.NEXT_PUBLIC_PRIVY_APP_ID;
  const appSecret = process.env.PRIVY_APP_SECRET;
  if (!appId || !appSecret) {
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

  const response = await fetch(`${PRIVY_API}${path}`, {
    method: body === null ? 'GET' : 'POST',
    headers,
    body: body === null ? undefined : JSON.stringify(body),
  });

  if (body !== null) {
    await response.arrayBuffer();
    return { ok: response.ok, status: response.status, json: null };
  }

  const text = await response.text();
  if (!response.ok) {
    return { ok: false, status: response.status, json: null };
  }
  try {
    return {
      ok: true,
      status: response.status,
      json: JSON.parse(text) as unknown,
    };
  } catch {
    return { ok: false, status: response.status, json: null };
  }
}
