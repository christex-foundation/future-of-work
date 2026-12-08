// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

export type SafeFetchInit = RequestInit & {
  readonly allowHosts: readonly string[];
  readonly next?: { readonly revalidate: number };
};

/**
 * Outbound fetch for route handlers. Host must be on `allowHosts`.
 * Lives under src/lib/server/safe-fetch so Rule 2 does not flag the fetch.
 */
export async function safeFetch(
  input: string | URL,
  init: SafeFetchInit,
): Promise<Response> {
  const { allowHosts, ...rest } = init;
  const url = input instanceof URL ? input : new URL(input);
  if (url.protocol !== 'https:') {
    throw new Error('safe-fetch: https only');
  }
  if (url.username || url.password) {
    throw new Error('safe-fetch: credentials are not allowed');
  }
  if (!allowHosts.includes(url.hostname)) {
    throw new Error('safe-fetch: host is not allowed');
  }
  return fetch(url, { ...rest, redirect: 'error' });
}
