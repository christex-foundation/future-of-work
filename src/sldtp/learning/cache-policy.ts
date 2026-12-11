// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

export const OFFLINE_PATH = '/offline.html' as const;

const SHELL_PATHS = new Set(['/offline.html', '/offline', '/offline/']);

export const CACHE_DENY_REASON = {
  METHOD: 'method',
  CROSS_ORIGIN: 'cross-origin',
  SET_COOKIE: 'set-cookie',
  STATUS: 'status',
  API: 'api',
  PERSONAL_CACHE: 'personal-cache',
  NOT_SHELL: 'not-shell',
} as const;

export type CacheDenyReason =
  (typeof CACHE_DENY_REASON)[keyof typeof CACHE_DENY_REASON];

export type CacheVerdict =
  | { readonly allowed: true }
  | { readonly allowed: false; readonly reason: CacheDenyReason };

const PERSONAL_CACHE_CONTROL = /\b(?:private|no-store)\b/i;

/**
 * Whether a response may be stored in the Serwist cache. Only the static
 * offline shell is eligible. API responses and Set-Cookie are refused. A
 * Cookie header on the request does not disqualify the shell, because the
 * body is static.
 */
export function cacheVerdict(
  request: Request,
  response: Response,
  origin: string,
): CacheVerdict {
  if (request.method !== 'GET') {
    return { allowed: false, reason: CACHE_DENY_REASON.METHOD };
  }
  const url = new URL(request.url);
  if (url.origin !== origin) {
    return { allowed: false, reason: CACHE_DENY_REASON.CROSS_ORIGIN };
  }
  if (response.headers.has('set-cookie')) {
    return { allowed: false, reason: CACHE_DENY_REASON.SET_COOKIE };
  }
  if (response.status !== 200) {
    return { allowed: false, reason: CACHE_DENY_REASON.STATUS };
  }
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
    return { allowed: false, reason: CACHE_DENY_REASON.API };
  }
  const cacheControl = response.headers.get('cache-control') ?? '';
  if (PERSONAL_CACHE_CONTROL.test(cacheControl)) {
    return { allowed: false, reason: CACHE_DENY_REASON.PERSONAL_CACHE };
  }
  if (!SHELL_PATHS.has(url.pathname)) {
    return { allowed: false, reason: CACHE_DENY_REASON.NOT_SHELL };
  }
  return { allowed: true };
}

export function mayCacheResponse(
  request: Request,
  response: Response,
  origin: string,
): boolean {
  return cacheVerdict(request, response, origin).allowed;
}
