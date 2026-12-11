// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { GET as getServerTime } from '@/app/api/server-time/route';
import {
  API_DEFAULT_CACHE_CONTROL,
  apiCacheControlFor,
  applyApiCacheControl,
  applyHtmlCacheControl,
  htmlCacheControlFor,
  isPublicApiCachePath,
  isPublicHtmlCachePath,
  PERSONAL_CACHE_CONTROL,
  PUBLIC_API_CACHE_CONTROL,
  PUBLIC_API_CACHE_PREFIXES,
  PUBLIC_HTML_CACHE_CONTROL,
  PUBLIC_HTML_CACHE_PATHS,
} from '@/lib/cache-control';
import { proxy } from '@/proxy';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);

interface CacheHeader {
  readonly key: string;
  readonly value: string;
}

interface CacheRule {
  readonly source: string;
  readonly headers: readonly CacheHeader[];
}

const vercelHeaders = (): readonly CacheRule[] => {
  const parsed = JSON.parse(
    readFileSync(path.join(repoRoot, 'vercel.json'), 'utf8'),
  ) as { headers?: readonly CacheRule[] };
  return parsed.headers ?? [];
};

const cacheControl = (
  rules: readonly CacheRule[],
  source: string,
): string | undefined =>
  rules
    .find((rule) => rule.source === source)
    ?.headers.find((header) => header.key.toLowerCase() === 'cache-control')
    ?.value;

describe('API Cache-Control default', () => {
  it('[AC:P12] default header on /api/server-time is private, no-store', async () => {
    const response = proxy(new NextRequest('http://localhost/api/server-time'));
    expect(response.headers.get('Cache-Control')).toBe(
      API_DEFAULT_CACHE_CONTROL,
    );

    const handlerResponse = await getServerTime(
      new NextRequest('http://localhost/api/server-time'),
    );
    expect(handlerResponse.headers.get('Cache-Control') ?? '').not.toMatch(
      /\bpublic\b/,
    );

    expect(cacheControl(vercelHeaders(), '/api/:path*')).toBe(
      API_DEFAULT_CACHE_CONTROL,
    );
  });

  it('[AC:P12] allowlist is only OG generators and the token-icon proxy', () => {
    expect([...PUBLIC_API_CACHE_PREFIXES]).toEqual([
      '/api/dynamic-og',
      '/api/token-icon',
    ]);
    expect(isPublicApiCachePath('/api/dynamic-og/listing')).toBe(true);
    expect(isPublicApiCachePath('/api/token-icon')).toBe(true);
    expect(isPublicApiCachePath('/api/token-icon/')).toBe(true);
    expect(apiCacheControlFor('/api/dynamic-og/talent')).toBe(
      PUBLIC_API_CACHE_CONTROL,
    );
    expect(isPublicApiCachePath('/api/server-time')).toBe(false);
    expect(isPublicApiCachePath('/api/og/get')).toBe(false);
    expect(isPublicApiCachePath('/api/homepage/stats')).toBe(false);

    const og = proxy(
      new NextRequest('http://localhost/api/dynamic-og/listing'),
    );
    expect(og.headers.get('Cache-Control')).toBe(PUBLIC_API_CACHE_CONTROL);
    expect(cacheControl(vercelHeaders(), '/api/dynamic-og/:path*')).toBe(
      PUBLIC_API_CACHE_CONTROL,
    );
    expect(cacheControl(vercelHeaders(), '/api/token-icon')).toBe(
      PUBLIC_API_CACHE_CONTROL,
    );
  });

  it('[AC:P12] a non-allowlisted route cannot stay public', () => {
    const headers = new Headers({
      'Cache-Control': 'public, max-age=60, s-maxage=60',
    });
    applyApiCacheControl('/api/server-time', headers);
    expect(headers.get('Cache-Control')).toBe(API_DEFAULT_CACHE_CONTROL);
    expect(headers.get('Cache-Control')).not.toMatch(/\bpublic\b/);

    applyApiCacheControl('/api/homepage/stats', headers);
    expect(headers.get('Cache-Control')).toBe(API_DEFAULT_CACHE_CONTROL);

    const html = proxy(new NextRequest('http://localhost/'));
    expect(html.headers.get('Cache-Control')).toBeNull();
  });

  it('[AC:P12] public HTML allowlist is only the home page and sign-in shell', () => {
    expect([...PUBLIC_HTML_CACHE_PATHS]).toEqual(['/', '/earn/signin']);
    expect(isPublicHtmlCachePath('/')).toBe(true);
    expect(isPublicHtmlCachePath('/earn/signin/')).toBe(true);
    expect(isPublicHtmlCachePath('/earn/dashboard')).toBe(false);
    expect(isPublicHtmlCachePath('/earn')).toBe(false);
    expect(htmlCacheControlFor('/')).toBe(PUBLIC_HTML_CACHE_CONTROL);
    expect(htmlCacheControlFor('/earn/signin')).toBe(PUBLIC_HTML_CACHE_CONTROL);
    expect(htmlCacheControlFor('/earn/dashboard')).toBe(PERSONAL_CACHE_CONTROL);
    expect(htmlCacheControlFor('/earn/dashboard')).not.toMatch(/\bpublic\b/);

    expect(cacheControl(vercelHeaders(), '/')).toBe(PUBLIC_HTML_CACHE_CONTROL);
    expect(cacheControl(vercelHeaders(), '/earn/signin')).toBe(
      PUBLIC_HTML_CACHE_CONTROL,
    );
  });

  it('[AC:P12] a non-allowlisted HTML path cannot stay public', () => {
    const headers: { value: string | undefined } = { value: undefined };
    const res = {
      setHeader: (name: string, value: string) => {
        if (name === 'Cache-Control') {
          headers.value = value;
        }
      },
    };

    applyHtmlCacheControl('/earn/dashboard', res);
    expect(headers.value).toBe(PERSONAL_CACHE_CONTROL);
    expect(headers.value).not.toMatch(/\bpublic\b/);

    applyHtmlCacheControl('/', res);
    expect(headers.value).toBe(PUBLIC_HTML_CACHE_CONTROL);
  });
});
