// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { ComponentType, ReactNode } from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  decideAuthMount,
  hasReturningSession,
  markPendingLogin,
  setPrivyClientFlags,
} from './auth-facade';
import type { AuthFacadeSession } from './use-auth';
import { AuthFacadeContext, SIGNED_OUT_AUTH } from './use-auth';

type PrivyTreeComponent = ComponentType<{
  readonly children: ReactNode;
  readonly onSessionChange: (session: AuthFacadeSession) => void;
}>;

export function AuthFacadeProvider({ children }: { children: ReactNode }) {
  const [intent, setIntent] = useState(false);
  const [loadComplete, setLoadComplete] = useState(false);
  const [returningUser, setReturningUser] = useState(false);
  const [privySession, setPrivySession] = useState<AuthFacadeSession | null>(
    null,
  );
  const [PrivyTree, setPrivyTree] = useState<PrivyTreeComponent | null>(null);

  const requestAuth = useCallback((): void => {
    markPendingLogin();
    setIntent(true);
  }, []);

  useEffect(() => {
    setReturningUser(hasReturningSession(document.cookie, window.localStorage));
    setLoadComplete(true);
  }, []);

  const decision = decideAuthMount({
    intent,
    loadComplete,
    returningUser,
  });

  useEffect(() => {
    if (!decision.mount || PrivyTree) {
      return;
    }
    setPrivyClientFlags({ ready: false, initializing: true });
    let cancelled = false;
    void import('./privy-tree-lazy')
      .then((mod) => mod.loadPrivyTree())
      .then((mod) => {
        if (!cancelled) {
          setPrivyTree(() => mod.PrivyTree);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [decision.mount, PrivyTree]);

  const value = useMemo(() => {
    if (privySession) {
      return {
        ...privySession,
        mounted: true,
        requestAuth,
      };
    }
    if (decision.mount || !loadComplete) {
      return {
        authenticated: false,
        ready: false,
        mounted: false,
        logout: SIGNED_OUT_AUTH.logout,
        requestAuth,
      };
    }
    return {
      ...SIGNED_OUT_AUTH,
      requestAuth,
    };
  }, [decision.mount, loadComplete, privySession, requestAuth]);

  return (
    <AuthFacadeContext.Provider value={value}>
      {PrivyTree ? (
        <PrivyTree onSessionChange={setPrivySession}>{children}</PrivyTree>
      ) : (
        children
      )}
    </AuthFacadeContext.Provider>
  );
}
