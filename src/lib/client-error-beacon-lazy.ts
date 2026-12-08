// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

export async function installClientErrorBeaconLazy(): Promise<void> {
  const { installClientErrorBeacon } = await import('./client-error-beacon');
  installClientErrorBeacon();
}
