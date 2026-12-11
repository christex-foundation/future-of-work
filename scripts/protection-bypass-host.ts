// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

const VERCEL_APP_SUFFIX = '.vercel.app';

/**
 * True when hostname is a `.vercel.app` DNS label suffix or an exact staging
 * host, and is not an exact production host. Pass PRODUCTION_HOST. If
 * production is a `.vercel.app` host and productionHosts is empty, the
 * suffix rule allows it.
 */
export function isAllowedProtectionBypassHost(
  hostname: string,
  productionHosts: readonly string[],
  stagingHosts: readonly string[],
): boolean {
  if (typeof hostname !== 'string' || hostname.length === 0) {
    return false;
  }
  const host = hostname.toLowerCase();
  for (const item of productionHosts) {
    if (item.toLowerCase() === host) {
      return false;
    }
  }
  if (
    host.endsWith(VERCEL_APP_SUFFIX) &&
    host.length > VERCEL_APP_SUFFIX.length
  ) {
    return true;
  }
  for (const item of stagingHosts) {
    if (item.toLowerCase() === host) {
      return true;
    }
  }
  return false;
}
