// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { afterEach, describe, expect, it } from 'vitest';

import {
  decideAuthMount,
  hasReturningSession,
  isPrivyClientReady,
  isPrivyInitializing,
  resetPrivyClientFlags,
  restorePendingLogin,
  setPrivyClientFlags,
} from './auth-facade';

afterEach(() => {
  restorePendingLogin(true, true);
  resetPrivyClientFlags();
});

describe('decideAuthMount', () => {
  it('keeps a public route signed-out on first paint', () => {
    expect(
      decideAuthMount({
        intent: false,
        loadComplete: false,
        returningUser: false,
      }),
    ).toEqual({ mount: false, reason: 'signed-out' });
  });

  it('mounts Privy on sign-in intent before load completes', () => {
    expect(
      decideAuthMount({
        intent: true,
        loadComplete: false,
        returningUser: false,
      }),
    ).toEqual({ mount: true, reason: 'intent' });
  });

  it('mounts Privy for a returning user only after load', () => {
    expect(
      decideAuthMount({
        intent: false,
        loadComplete: false,
        returningUser: true,
      }),
    ).toEqual({ mount: false, reason: 'signed-out' });
    expect(
      decideAuthMount({
        intent: false,
        loadComplete: true,
        returningUser: true,
      }),
    ).toEqual({ mount: true, reason: 'returning-after-load' });
  });

  it('does not mount after load when there is no session', () => {
    expect(
      decideAuthMount({
        intent: false,
        loadComplete: true,
        returningUser: false,
      }),
    ).toEqual({ mount: false, reason: 'signed-out' });
  });
});

describe('hasReturningSession', () => {
  it('is false with no cookies or storage', () => {
    expect(hasReturningSession('', undefined)).toBe(false);
    expect(hasReturningSession('theme=day', undefined)).toBe(false);
  });

  it('detects a Privy token or the user-id hint', () => {
    expect(hasReturningSession('privy-token=abc', undefined)).toBe(true);
    expect(hasReturningSession('user-id-hint=user_1', undefined)).toBe(true);
    expect(
      hasReturningSession('theme=day; privy-token=abc; x=1', undefined),
    ).toBe(true);
  });

  it('ignores empty cookie values', () => {
    expect(hasReturningSession('privy-token=', undefined)).toBe(false);
    expect(hasReturningSession('user-id-hint=', undefined)).toBe(false);
  });

  it('detects Privy JS storage when the cookie is HttpOnly', () => {
    const storage = {
      getItem: (key: string): string | null =>
        key === 'privy:token' ? 'jwt' : null,
    };
    expect(hasReturningSession('', storage)).toBe(true);
    expect(
      hasReturningSession('', {
        getItem: (key: string): string | null =>
          key === 'privy:refresh_token' ? 'r' : null,
      }),
    ).toBe(true);
    expect(
      hasReturningSession('theme=day', {
        getItem: (): string | null => null,
      }),
    ).toBe(false);
  });
});

describe('privy client flags', () => {
  it('starts unset and tracks initializing vs ready', () => {
    expect(isPrivyClientReady()).toBe(false);
    expect(isPrivyInitializing()).toBe(false);
    setPrivyClientFlags({ ready: false, initializing: true });
    expect(isPrivyClientReady()).toBe(false);
    expect(isPrivyInitializing()).toBe(true);
    setPrivyClientFlags({ ready: true, initializing: false });
    expect(isPrivyClientReady()).toBe(true);
    expect(isPrivyInitializing()).toBe(false);
  });
});
