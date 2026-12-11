// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

export const USER_ID_HINT_COOKIE = 'user-id-hint';
export const PRIVY_TOKEN_COOKIE = 'privy-token';
export const PRIVY_TOKEN_STORAGE_KEY = 'privy:token';
export const PRIVY_REFRESH_STORAGE_KEY = 'privy:refresh_token';

type CookieOrStorage = {
  readonly getItem: (key: string) => string | null;
};

export type AuthMountInput = {
  readonly intent: boolean;
  readonly loadComplete: boolean;
  readonly returningUser: boolean;
};

export type AuthMountDecision =
  | { readonly mount: false; readonly reason: 'signed-out' }
  | { readonly mount: true; readonly reason: 'intent' }
  | { readonly mount: true; readonly reason: 'returning-after-load' };

/**
 * When the auth facade should mount Privy.
 * First paint is always signed-out. Sign-in intent mounts immediately.
 * A returning session mounts only after load.
 */
export const decideAuthMount = (input: AuthMountInput): AuthMountDecision => {
  if (input.intent) {
    return { mount: true, reason: 'intent' };
  }
  if (input.loadComplete && input.returningUser) {
    return { mount: true, reason: 'returning-after-load' };
  }
  return { mount: false, reason: 'signed-out' };
};

const cookieRe = (name: string): RegExp =>
  new RegExp(`(?:^|;\\s*)${name}=([^;]*)`);

const cookieHasValue = (cookieHeader: string, name: string): boolean => {
  const match = cookieRe(name).exec(cookieHeader);
  return Boolean(match?.[1]);
};

/**
 * A returning browser session is a Privy cookie, the listing-page
 * user-id hint, or Privy's JS storage keys. `privy-token` can be
 * HttpOnly, so `document.cookie` alone is not enough.
 * Server session checks are unchanged.
 */
export const hasReturningSession = (
  cookieHeader: string,
  storage: CookieOrStorage | undefined,
): boolean => {
  if (cookieHasValue(cookieHeader, PRIVY_TOKEN_COOKIE)) {
    return true;
  }
  if (cookieHasValue(cookieHeader, USER_ID_HINT_COOKIE)) {
    return true;
  }
  if (!storage) {
    return false;
  }
  return Boolean(
    storage.getItem(PRIVY_TOKEN_STORAGE_KEY) ||
      storage.getItem(PRIVY_REFRESH_STORAGE_KEY),
  );
};

type PrivyClientFlags = {
  ready: boolean;
  initializing: boolean;
};

let privyFlags: PrivyClientFlags = {
  ready: false,
  initializing: false,
};

export const isPrivyClientReady = (): boolean => privyFlags.ready;

export const isPrivyInitializing = (): boolean => privyFlags.initializing;

export const setPrivyClientFlags = (flags: PrivyClientFlags): void => {
  privyFlags = flags;
};

export const resetPrivyClientFlags = (): void => {
  privyFlags = { ready: false, initializing: false };
};

export type LogoutFn = () => Promise<void>;

/**
 * Privy returns a new `logout` every render. Effects that depend on that
 * identity loop. Hold the latest logout behind a stable callback.
 */
export const createStableLogout = (getLogout: () => LogoutFn): LogoutFn => {
  return () => getLogout()();
};

export type RestorePendingLoginInput = {
  readonly pendingLogin: boolean;
  readonly mounted: boolean;
};

/**
 * Re-open login only after Privy has mounted and intent is still pending.
 */
export const shouldRestorePendingLogin = (
  input: RestorePendingLoginInput,
): boolean => input.mounted && input.pendingLogin;

/**
 * Consume-once: the first caller that sees a pending login takes it.
 */
export const consumePendingLogin = (pending: boolean): boolean => pending;
