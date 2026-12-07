// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
/**
 * Personal and authenticated responses. Public homepage APIs keep
 * their own Cache-Control; do not apply this as `/api/:path*`.
 */
export const PERSONAL_CACHE_CONTROL = 'private, no-store';

export const setPersonalCacheControl = (res: {
  setHeader: (name: string, value: string) => unknown;
}): void => {
  res.setHeader('Cache-Control', PERSONAL_CACHE_CONTROL);
};

/**
 * Sets {@link PERSONAL_CACHE_CONTROL} on every response the handler returns.
 */
export const withPersonalCache = <TArgs extends unknown[]>(
  handler: (...args: TArgs) => Promise<Response>,
): ((...args: TArgs) => Promise<Response>) => {
  return async (...args: TArgs): Promise<Response> => {
    const response = await handler(...args);
    response.headers.set('Cache-Control', PERSONAL_CACHE_CONTROL);
    return response;
  };
};
