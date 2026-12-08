// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { createContext, useContext } from 'react';

export type AuthFacadeSession = {
  readonly authenticated: boolean;
  readonly ready: boolean;
  readonly logout: () => Promise<void>;
};

export type AuthFacadeValue = AuthFacadeSession & {
  readonly mounted: boolean;
  readonly requestAuth: () => void;
};

const noopLogout = async (): Promise<void> => {};
const noopRequestAuth = (): void => {};

export const SIGNED_OUT_AUTH: AuthFacadeValue = {
  authenticated: false,
  ready: true,
  mounted: false,
  logout: noopLogout,
  requestAuth: noopRequestAuth,
};

export const AuthFacadeContext = createContext<AuthFacadeValue | null>(null);

export function useAuth(): AuthFacadeValue {
  return useContext(AuthFacadeContext) ?? SIGNED_OUT_AUTH;
}
