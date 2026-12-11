// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
/**
 * Default for every `/api/*` response (ADR-0045). A shared cache must not
 * store one user's API body and serve it to another user.
 */
export const PERSONAL_CACHE_CONTROL = 'private, no-store';
export const API_DEFAULT_CACHE_CONTROL = PERSONAL_CACHE_CONTROL;

/**
 * Shared-cache value for {@link PUBLIC_API_CACHE_PREFIXES} only.
 */
export const PUBLIC_API_CACHE_CONTROL =
  'public, max-age=86400, s-maxage=86400, stale-while-revalidate=86400';

/**
 * Prefixes that may send `public` or `s-maxage`. Keep this list tiny.
 *
 * `/api/dynamic-og`: OG image generators. Query-param in, image out. No
 * session. Social crawlers reuse one CDN copy per URL.
 *
 * `/api/token-icon`: raster icon proxy keyed by URL. Same bytes for every
 * caller. No session.
 */
export const PUBLIC_API_CACHE_PREFIXES = [
  '/api/dynamic-og',
  '/api/token-icon',
] as const;

/**
 * Shared-cache value for {@link PUBLIC_HTML_CACHE_PATHS} only.
 * Pages Router `getServerSideProps` overwrites vercel.json and Next
 * `headers()` with `private, no-cache, no-store`. Allowlisted pages
 * must set this on the response themselves.
 */
export const PUBLIC_HTML_CACHE_CONTROL =
  'public, s-maxage=60, stale-while-revalidate=600';

/**
 * Exact Pages Router paths that may send public HTML cache. Keep this
 * list tiny. Signed-in or personalised HTML must not be listed.
 *
 * `/`: marketing home. `getServerSideProps` loads published, non-private
 * listings only. No cookies. No session. Same HTML for every caller.
 *
 * `/earn/signin`: sign-in shell. No `getServerSideProps`. The redirect
 * path lives in localStorage. Same HTML for every caller.
 */
export const PUBLIC_HTML_CACHE_PATHS = ['/', '/earn/signin'] as const;

const normalizePathname = (pathname: string): string => {
  const pathOnly = pathname.split('?')[0] ?? pathname;
  if (pathOnly.length > 1 && pathOnly.endsWith('/')) {
    return pathOnly.slice(0, -1);
  }
  return pathOnly;
};

export const isPublicApiCachePath = (pathname: string): boolean => {
  const normalized = normalizePathname(pathname);
  return PUBLIC_API_CACHE_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`),
  );
};

export const isPublicHtmlCachePath = (pathname: string): boolean => {
  const normalized = normalizePathname(pathname);
  return (PUBLIC_HTML_CACHE_PATHS as readonly string[]).includes(normalized);
};

export const apiCacheControlFor = (pathname: string): string =>
  isPublicApiCachePath(pathname)
    ? PUBLIC_API_CACHE_CONTROL
    : API_DEFAULT_CACHE_CONTROL;

/**
 * Sets Cache-Control from {@link apiCacheControlFor}, replacing any value
 * already on the headers. Non-allowlisted routes cannot stay public.
 */
export const applyApiCacheControl = (
  pathname: string,
  headers: { set: (name: string, value: string) => unknown },
): void => {
  headers.set('Cache-Control', apiCacheControlFor(pathname));
};

/**
 * HTML Cache-Control from {@link isPublicHtmlCachePath}. The default is
 * {@link PERSONAL_CACHE_CONTROL}. Only {@link PUBLIC_HTML_CACHE_PATHS}
 * may be public.
 */
export const htmlCacheControlFor = (pathname: string): string =>
  isPublicHtmlCachePath(pathname)
    ? PUBLIC_HTML_CACHE_CONTROL
    : PERSONAL_CACHE_CONTROL;

/**
 * Sets Cache-Control on a Pages Router response from
 * {@link htmlCacheControlFor}. Call from `getServerSideProps` so Next
 * does not keep its no-store default.
 */
export const applyHtmlCacheControl = (
  pathname: string,
  res: { setHeader: (name: string, value: string) => unknown },
): void => {
  res.setHeader('Cache-Control', htmlCacheControlFor(pathname));
};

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
