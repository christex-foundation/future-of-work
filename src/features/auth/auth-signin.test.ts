// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { afterEach, describe, expect, it } from 'vitest';

import { markPendingLogin, restorePendingLogin } from './auth-facade';
import { createStableLogout } from './stable-logout';

afterEach(() => {
  restorePendingLogin(true);
});

describe('Privy session bridge', () => {
  it('does not loop when usePrivy returns a new logout each render', async () => {
    let latestLogoutId = 0;
    let calls = 0;
    const logoutById = new Map<number, () => Promise<void>>();

    const getLogout = (): (() => Promise<void>) => {
      const id = latestLogoutId;
      const existing = logoutById.get(id);
      if (existing) {
        return existing;
      }
      const logout = async (): Promise<void> => {
        calls += 1;
        expect(id).toBe(latestLogoutId);
      };
      logoutById.set(id, logout);
      return logout;
    };

    const stableLogout = createStableLogout(getLogout);
    let sessionLogout: (() => Promise<void>) | null = null;
    let sessionUpdates = 0;

    for (let render = 0; render < 20; render += 1) {
      latestLogoutId = render;
      const nextSession = {
        authenticated: false,
        ready: true,
        logout: stableLogout,
      };
      if (sessionLogout !== nextSession.logout) {
        sessionLogout = nextSession.logout;
        sessionUpdates += 1;
      }
    }

    expect(sessionUpdates).toBe(1);
    await stableLogout();
    expect(calls).toBe(1);
  });
});

describe('login intent before Privy mounts', () => {
  it('opens the dialog after the Privy tree mounts', () => {
    markPendingLogin();
    expect(restorePendingLogin(false)).toBe(false);
    expect(restorePendingLogin(true)).toBe(true);
    expect(restorePendingLogin(true)).toBe(false);
  });
});
