// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { createContext, useContext, useEffect } from 'react';

import { shouldRestorePendingLogin } from './auth-facade';

export type AuthFacadeSession = {
  readonly authenticated: boolean;
  readonly ready: boolean;
  readonly logout: () => Promise<void>;
};

export type AuthFacadeValue = AuthFacadeSession & {
  readonly mounted: boolean;
  readonly pendingLogin: boolean;
  readonly requestAuth: () => void;
  readonly clearPendingLogin: () => boolean;
};

const noopLogout = async (): Promise<void> => {};
const noopRequestAuth = (): void => {};
const noopClearPendingLogin = (): boolean => false;

export const SIGNED_OUT_AUTH: AuthFacadeValue = {
  authenticated: false,
  ready: true,
  mounted: false,
  pendingLogin: false,
  logout: noopLogout,
  requestAuth: noopRequestAuth,
  clearPendingLogin: noopClearPendingLogin,
};

export const AuthFacadeContext = createContext<AuthFacadeValue | null>(null);

export function useAuth(): AuthFacadeValue {
  return useContext(AuthFacadeContext) ?? SIGNED_OUT_AUTH;
}

/**
 * Re-open a login dialog after Privy mounts. The first consumer in the
 * tree wins so Header and AuthWrapper do not both show a dialog.
 */
export function useRestorePendingLogin(onOpen: () => void): void {
  const { pendingLogin, mounted, clearPendingLogin } = useAuth();

  useEffect(() => {
    if (!shouldRestorePendingLogin({ pendingLogin, mounted })) {
      return;
    }
    if (clearPendingLogin()) {
      onOpen();
    }
  }, [pendingLogin, mounted, clearPendingLogin, onOpen]);
}
