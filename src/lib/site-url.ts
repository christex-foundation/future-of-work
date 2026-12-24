// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

export type SiteUrlAppEnv =
  | 'development'
  | 'test'
  | 'staging'
  | 'preview'
  | 'production';

export type ResolvePublicSiteUrlInput = {
  readonly appEnv: SiteUrlAppEnv;
  readonly siteUrl: string | undefined;
  readonly vercelUrl: string | undefined;
  readonly vercelBranchUrl: string | undefined;
};

/**
 * Strip a trailing slash and add a scheme when the configured origin has none.
 */
export const normalizePublicSiteUrl = (configured: string): string => {
  const trimmed = configured.trim();
  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  return withProtocol.replace(/\/+$/, '');
};

/**
 * Join an origin (with or without a trailing slash) and a site path.
 * `new URL('/api/...', origin + '/')` so a missing slash on the env
 * origin cannot produce `https://example.comapi/wallet/price`.
 */
export const joinSitePath = (baseUrl: string, path: string): string => {
  const origin = normalizePublicSiteUrl(baseUrl);
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return new URL(normalizedPath, `${origin}/`).href;
};

/**
 * Public origin for this deployment. Prefers `NEXT_PUBLIC_SITE_URL` over
 * Vercel preview hosts (`VERCEL_URL`, `VERCEL_BRANCH_URL`). Outside
 * production, `VERCEL_URL` is the last-resort fallback when the site URL
 * is unset (ADR-0021). `VERCEL_BRANCH_URL` is never used.
 */
export const resolvePublicSiteUrl = (
  input: ResolvePublicSiteUrlInput,
): string => {
  void input.vercelBranchUrl;
  const configured = input.siteUrl?.trim();
  if (configured) {
    return normalizePublicSiteUrl(configured);
  }
  const vercelUrl = input.vercelUrl?.trim();
  if (input.appEnv !== 'production' && vercelUrl) {
    return normalizePublicSiteUrl(vercelUrl);
  }
  throw new Error(
    'Missing required environment variable NEXT_PUBLIC_SITE_URL.',
  );
};
