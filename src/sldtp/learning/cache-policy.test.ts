// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { describe, expect, it } from 'vitest';

import { CACHE_DENY_REASON, cacheVerdict, OFFLINE_PATH } from './cache-policy';

const ORIGIN = 'https://example.test';

const shellRequest = (
  init: {
    readonly url?: string;
    readonly method?: string;
    readonly headers?: HeadersInit;
  } = {},
): Request =>
  new Request(init.url ?? `${ORIGIN}${OFFLINE_PATH}`, {
    method: init.method ?? 'GET',
    ...(init.headers === undefined ? {} : { headers: init.headers }),
  });

const shellResponse = (
  init: { readonly status?: number; readonly headers?: HeadersInit } = {},
): Response =>
  new Response('<html></html>', {
    status: init.status ?? 200,
    headers: init.headers ?? { 'content-type': 'text/html' },
  });

describe('cacheVerdict', () => {
  it('[AC:P14][AC:OFL-01a] allows a same-origin GET of the offline shell', () => {
    expect(cacheVerdict(shellRequest(), shellResponse(), ORIGIN)).toEqual({
      allowed: true,
    });
  });

  it('[AC:P14] refuses POST', () => {
    expect(
      cacheVerdict(shellRequest({ method: 'POST' }), shellResponse(), ORIGIN),
    ).toEqual({ allowed: false, reason: CACHE_DENY_REASON.METHOD });
  });

  it('[AC:P14] refuses a cross-origin response', () => {
    expect(
      cacheVerdict(
        new Request('https://cdn.example.invalid/offline.html'),
        shellResponse(),
        ORIGIN,
      ),
    ).toEqual({ allowed: false, reason: CACHE_DENY_REASON.CROSS_ORIGIN });
  });

  it('[AC:P14] still allows the static shell when the request has a Cookie header', () => {
    expect(
      cacheVerdict(
        shellRequest({ headers: { cookie: 'session=1' } }),
        shellResponse(),
        ORIGIN,
      ),
    ).toEqual({ allowed: true });
  });

  it('[AC:P14] refuses a response with Set-Cookie', () => {
    expect(
      cacheVerdict(
        shellRequest(),
        shellResponse({ headers: { 'set-cookie': 'session=1; Path=/' } }),
        ORIGIN,
      ),
    ).toEqual({ allowed: false, reason: CACHE_DENY_REASON.SET_COOKIE });
  });

  it('[AC:P14] refuses a non-200 response', () => {
    expect(
      cacheVerdict(shellRequest(), shellResponse({ status: 500 }), ORIGIN),
    ).toEqual({ allowed: false, reason: CACHE_DENY_REASON.STATUS });
  });

  it('[AC:P14][AC:OFL-01a] never caches /api responses', () => {
    expect(
      cacheVerdict(
        new Request(`${ORIGIN}/api/learn/sync`),
        new Response('{}', {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
        ORIGIN,
      ),
    ).toEqual({ allowed: false, reason: CACHE_DENY_REASON.API });
  });

  it('[AC:P14] refuses Cache-Control private or no-store', () => {
    expect(
      cacheVerdict(
        shellRequest(),
        shellResponse({ headers: { 'cache-control': 'private, max-age=0' } }),
        ORIGIN,
      ),
    ).toEqual({ allowed: false, reason: CACHE_DENY_REASON.PERSONAL_CACHE });
    expect(
      cacheVerdict(
        shellRequest(),
        shellResponse({ headers: { 'cache-control': 'no-store' } }),
        ORIGIN,
      ),
    ).toEqual({ allowed: false, reason: CACHE_DENY_REASON.PERSONAL_CACHE });
  });

  it('[AC:P14] refuses authenticated pages and other documents', () => {
    expect(
      cacheVerdict(new Request(`${ORIGIN}/`), shellResponse(), ORIGIN),
    ).toEqual({ allowed: false, reason: CACHE_DENY_REASON.NOT_SHELL });
    expect(
      cacheVerdict(
        new Request(`${ORIGIN}/earn/dashboard`),
        shellResponse(),
        ORIGIN,
      ),
    ).toEqual({ allowed: false, reason: CACHE_DENY_REASON.NOT_SHELL });
  });
});
