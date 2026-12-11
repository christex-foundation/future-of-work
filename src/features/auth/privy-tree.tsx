// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { PrivyProvider, usePrivy } from '@privy-io/react-auth';
import { createSolanaRpc, createSolanaRpcSubscriptions } from '@solana/kit';
import type { ReactNode } from 'react';
import { useCallback, useEffect, useRef } from 'react';

import { setPrivyClientFlags } from './auth-facade';
import type { AuthFacadeSession } from './use-auth';

type PrivyTreeProps = {
  readonly children: ReactNode;
  readonly onSessionChange: (session: AuthFacadeSession) => void;
};

const PRIVY_CONFIG = {
  loginMethods: ['email'] as const,
  solana: {
    rpcs: {
      'solana:mainnet': {
        rpc: createSolanaRpc(`https://${process.env.NEXT_PUBLIC_RPC_URL}`),
        rpcSubscriptions: createSolanaRpcSubscriptions(
          `${process.env.NEXT_PUBLIC_RPC_WS_URL}`,
        ),
      },
    },
  },
};

export function PrivyTree({ children, onSessionChange }: PrivyTreeProps) {
  return (
    <PrivyProvider
      config={PRIVY_CONFIG}
      appId={process.env.NEXT_PUBLIC_PRIVY_APP_ID!}
    >
      <PrivySessionBridge onSessionChange={onSessionChange} />
      {children}
    </PrivyProvider>
  );
}

function PrivySessionBridge({
  onSessionChange,
}: {
  readonly onSessionChange: (session: AuthFacadeSession) => void;
}): null {
  const { authenticated, ready, logout } = usePrivy();
  const logoutRef = useRef(logout);
  logoutRef.current = logout;
  const stableLogout = useCallback((): Promise<void> => {
    return logoutRef.current();
  }, []);

  useEffect(() => {
    setPrivyClientFlags({ ready, initializing: !ready });
    onSessionChange({
      authenticated,
      ready,
      logout: stableLogout,
    });
  }, [authenticated, ready, onSessionChange, stableLogout]);

  return null;
}
