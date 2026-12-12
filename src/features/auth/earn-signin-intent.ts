// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

/** Survives the Privy tree remount that Header handles with pending login. */
let started = false;

export const THIRD_PARTY_AUTH_REQUEST =
  /@privy-io|privy-tree|walletconnect|auth\.privy\.io|rpc\.privy\.systems/i;

export type EarnSigninShell =
  | { readonly kind: 'first-view' }
  | { readonly kind: 'loading' }
  | { readonly kind: 'login' };

export const isEarnSigninStarted = (): boolean => started;

export const markEarnSigninStarted = (): void => {
  started = true;
};

export const resetEarnSigninStarted = (): void => {
  started = false;
};

export const isThirdPartyAuthRequest = (value: string): boolean =>
  THIRD_PARTY_AUTH_REQUEST.test(value);

export const earnSigninShell = (
  intent: boolean,
  loginLoaded: boolean,
): EarnSigninShell => {
  if (loginLoaded) {
    return { kind: 'login' };
  }
  if (intent) {
    return { kind: 'loading' };
  }
  return { kind: 'first-view' };
};

/** Sign-in tap: record intent, then load Privy through the existing facade. */
export const beginEarnSigninIntent = (requestAuth: () => void): void => {
  markEarnSigninStarted();
  requestAuth();
};
