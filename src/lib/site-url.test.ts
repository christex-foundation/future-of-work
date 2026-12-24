// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { describe, expect, it } from 'vitest';

import { joinSitePath, resolvePublicSiteUrl } from './site-url';

describe('joinSitePath', () => {
  it('[AC:#242/I242-8] builds /api/wallet/price from a base URL with no trailing slash', (): void => {
    expect(joinSitePath('https://example.com', '/api/wallet/price')).toBe(
      'https://example.com/api/wallet/price',
    );
  });

  it('[AC:#242/I242-8] builds /api/wallet/price from a base URL with a trailing slash', (): void => {
    expect(joinSitePath('https://example.com/', '/api/wallet/price')).toBe(
      'https://example.com/api/wallet/price',
    );
  });
});

describe('resolvePublicSiteUrl', () => {
  it('[AC:#242/I242-21] prefers NEXT_PUBLIC_SITE_URL over VERCEL_URL and VERCEL_BRANCH_URL', (): void => {
    expect(
      resolvePublicSiteUrl({
        appEnv: 'preview',
        siteUrl: 'https://app.example.com/',
        vercelUrl: 'preview.example.com',
        vercelBranchUrl: 'branch.preview.example.com',
      }),
    ).toBe('https://app.example.com');
  });

  it('falls back to VERCEL_URL outside production when the site URL is unset', (): void => {
    expect(
      resolvePublicSiteUrl({
        appEnv: 'preview',
        siteUrl: undefined,
        vercelUrl: 'preview.example.com',
        vercelBranchUrl: 'branch.preview.example.com',
      }),
    ).toBe('https://preview.example.com');
  });

  it('does not use VERCEL_BRANCH_URL when VERCEL_URL is unset', (): void => {
    expect(() =>
      resolvePublicSiteUrl({
        appEnv: 'preview',
        siteUrl: undefined,
        vercelUrl: undefined,
        vercelBranchUrl: 'branch.preview.example.com',
      }),
    ).toThrow(/NEXT_PUBLIC_SITE_URL/);
  });

  it('throws in production when the site URL is unset even if Vercel hosts are set', (): void => {
    expect(() =>
      resolvePublicSiteUrl({
        appEnv: 'production',
        siteUrl: undefined,
        vercelUrl: 'preview.example.com',
        vercelBranchUrl: 'branch.preview.example.com',
      }),
    ).toThrow(/NEXT_PUBLIC_SITE_URL/);
  });
});
