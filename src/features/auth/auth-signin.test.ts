// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

import {
  decideLoginOpen,
  decideLoginOverlay,
  markPendingLogin,
  restorePendingLogin,
} from './auth-facade';
import { createStableLogout } from './stable-logout';

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..',
);

afterEach(() => {
  restorePendingLogin(true, true);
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
    expect(restorePendingLogin(false, false)).toBe(false);
    expect(restorePendingLogin(true, false)).toBe(true);
    expect(restorePendingLogin(true, false)).toBe(false);
  });

  it('does not re-trigger login when authenticated and clears the pending flag', () => {
    markPendingLogin();
    expect(restorePendingLogin(true, true)).toBe(false);
    expect(restorePendingLogin(true, false)).toBe(false);
  });
});

describe('sign-in overlay after authentication', () => {
  it('closes and does not reopen when authenticated, including with ?login or hash', () => {
    expect(
      decideLoginOverlay({
        ready: true,
        authenticated: true,
        hasLoginParam: true,
        hash: '#emailPreferences',
      }),
    ).toEqual({ action: 'close' });
    expect(
      decideLoginOverlay({
        ready: true,
        authenticated: true,
        hasLoginParam: false,
        hash: '#wallet',
      }),
    ).toEqual({ action: 'close' });
    expect(
      decideLoginOverlay({
        ready: true,
        authenticated: true,
        hasLoginParam: false,
        hash: '#dispute-submission-1',
      }),
    ).toEqual({ action: 'close' });
    expect(decideLoginOpen({ isOpen: true, authenticated: true })).toEqual({
      arm: false,
      close: true,
    });
    expect(decideLoginOpen({ isOpen: false, authenticated: true })).toEqual({
      arm: false,
      close: false,
    });
  });

  it('opens from a URL trigger only while signed out', () => {
    expect(
      decideLoginOverlay({
        ready: true,
        authenticated: false,
        hasLoginParam: true,
        hash: '',
      }),
    ).toEqual({ action: 'open' });
    expect(
      decideLoginOverlay({
        ready: true,
        authenticated: false,
        hasLoginParam: false,
        hash: '#wallet',
      }),
    ).toEqual({ action: 'open' });
    expect(
      decideLoginOverlay({
        ready: false,
        authenticated: false,
        hasLoginParam: true,
        hash: '',
      }),
    ).toEqual({ action: 'idle' });
    expect(decideLoginOpen({ isOpen: true, authenticated: false })).toEqual({
      arm: true,
      close: false,
    });
  });

  it('Header and Login wire the overlay close path and drop the isLoginOpen dep', () => {
    const headerSource = readFileSync(
      path.join(root, 'src/features/navbar/components/Header.tsx'),
      'utf8',
    );
    const loginSource = readFileSync(
      path.join(root, 'src/features/auth/components/Login.tsx'),
      'utf8',
    );

    expect(headerSource).toMatch(
      /restorePendingLogin\(mounted,\s*authenticated\)/,
    );
    expect(headerSource).toMatch(/decideLoginOverlay\(/);
    expect(headerSource).toMatch(
      /\[openLogin,\s*onLoginClose,\s*ready,\s*authenticated,\s*searchParams\]/,
    );
    expect(headerSource).not.toMatch(
      /\[isLoginOpen,\s*openLogin,\s*ready,\s*authenticated,\s*searchParams\]/,
    );
    expect(loginSource).toMatch(/decideLoginOpen\(/);
    expect(loginSource).toMatch(/open=\{isOpen && !authenticated\}/);
  });
});
