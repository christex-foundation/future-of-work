// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
export const AUTH_MODULE = 'auth' as const;

export type AuthModuleId = typeof AUTH_MODULE;

export const STEP_UP_COOKIE = 'sldtp-step-up';
export const STEP_UP_TTL_SECONDS = 8 * 60 * 60;
export const SENSITIVE_STEP_UP_TTL_SECONDS = 15 * 60;

export const PRIVILEGED_ROLE_GRANTS = {
  ADMIN: ['ADMIN', 'GOD'],
  HUB_MANAGER: ['HUB_MANAGER'],
} as const;

export type PrivilegedRole = keyof typeof PRIVILEGED_ROLE_GRANTS;
export type StepUpFreshness = 'standard' | 'sensitive';

export type Clock = {
  readonly now: () => number;
};

export type PrivySession = {
  readonly userId: string;
  readonly sessionId: string;
  readonly expiration: number;
  readonly accessToken: string;
};

export type StepUpClaims = {
  readonly v: 1;
  readonly sub: string;
  readonly sid: string;
  readonly iat: number;
  readonly exp: number;
};

export type StepUpVerifyResult =
  | { readonly ok: true; readonly claims: StepUpClaims }
  | {
      readonly ok: false;
      readonly reason:
        | 'missing'
        | 'invalid'
        | 'expired'
        | 'mismatch'
        | 'secret';
    };

export type PrivilegedUser = {
  readonly id: string;
  readonly role: string;
  readonly privyDid: string;
};

export type RequireRoleSuccess = {
  readonly ok: true;
  readonly user: PrivilegedUser;
  readonly session: PrivySession;
};

export type RequireRoleFailure = {
  readonly ok: false;
  readonly status: 401 | 403;
  readonly body: {
    readonly error: 'unauthorized' | 'forbidden' | 'step_up_required';
  };
};

export type PrivilegedPageState =
  | { readonly kind: 'unauthenticated' }
  | { readonly kind: 'forbidden' }
  | { readonly kind: 'step_up_required' }
  | { readonly kind: 'ok'; readonly user: PrivilegedUser };

export type InitEmailStepUpResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly code: 'no_login_email' | 'privy_error' };

export type VerifyEmailStepUpResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly code: 'invalid_code' | 'privy_error' };

export function roleSatisfies(
  userRole: string,
  required: readonly PrivilegedRole[],
): boolean {
  return required.some((role) => {
    const grants: readonly string[] = PRIVILEGED_ROLE_GRANTS[role];
    return grants.includes(userRole);
  });
}
