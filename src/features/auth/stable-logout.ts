// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

export type LogoutFn = () => Promise<void>;

/**
 * Privy returns a new `logout` every render. Effects that depend on that
 * identity loop. Hold the latest logout behind a stable callback.
 */
export const createStableLogout = (getLogout: () => LogoutFn): LogoutFn => {
  return () => getLogout()();
};
