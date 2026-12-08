// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// The one header check. Replaces any external scanner.
// Exit Bar S7 (security headers and CSP), P12 (cache classes), G2 (function
// region), G7 (staging identity), H10 (/healthz headers).
import type { APIResponse } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { CSP_DEAD_HOSTS } from '@/lib/security-headers';

function header(response: APIResponse, name: string): string {
  return response.headers()[name.toLowerCase()] ?? '';
}

function directive(csp: string, name: string): string {
  return (
    csp
      .split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${name} `)) ?? ''
  );
}

function assertBaseline(label: string, response: APIResponse): void {
  expect
    .soft(header(response, 'strict-transport-security'), `${label} HSTS`)
    .toContain('max-age=31536000');
  expect
    .soft(header(response, 'x-content-type-options'), `${label} nosniff`)
    .toBe('nosniff');
  expect
    .soft(header(response, 'referrer-policy'), `${label} referrer`)
    .toBe('strict-origin-when-cross-origin');
  expect
    .soft(header(response, 'x-frame-options'), `${label} frame`)
    .toBe('SAMEORIGIN');
  const permissions = header(response, 'permissions-policy');
  for (const denied of ['camera=()', 'microphone=()', 'geolocation=()']) {
    expect.soft(permissions, `${label} permissions`).toContain(denied);
  }
}

test('security, cache and identity headers on a page, an API route and a static asset @public', async ({
  request,
  baseURL,
}) => {
  const page = await request.get('/');
  const api = await request.get('/api/server-time');
  const health = await request.get('/healthz');

  const html = await page.text();
  const assetPath = /\/_next\/static\/[^"'\\\s]+\.(?:js|css)/.exec(html)?.[0];
  expect(assetPath, 'the home page links a static asset').toBeDefined();
  const asset = await request.get(assetPath ?? '/');

  assertBaseline('page', page);
  assertBaseline('api', api);
  assertBaseline('asset', asset);

  // S7: no unsafe-eval and no unsafe-inline in script-src on a page.
  const script = directive(
    header(page, 'content-security-policy'),
    'script-src',
  );
  expect.soft(script, 'page has a script-src').not.toBe('');
  const forbiddenScriptSrc = [
    `'unsafe-${'eval'}'`,
    `'unsafe-${'inline'}'`,
  ] as const;
  for (const token of forbiddenScriptSrc) {
    expect.soft(script, `script-src ${token}`).not.toContain(token);
  }
  for (const dead of CSP_DEAD_HOSTS) {
    expect
      .soft(header(page, 'content-security-policy'), `CSP names ${dead}`)
      .not.toContain(dead);
  }

  // S7: CORS allows only needed origins.
  expect
    .soft(header(api, 'access-control-allow-origin'), 'API CORS origin')
    .not.toBe('*');

  // P12: one URL per cache class.
  expect
    .soft(header(asset, 'cache-control'), 'static asset cache')
    .toMatch(/max-age=31536000.*immutable|immutable.*max-age=31536000/);
  expect
    .soft(header(health, 'cache-control'), 'healthz cache')
    .toContain('no-store');
  expect
    .soft(header(api, 'cache-control'), 'api cache not public')
    .not.toMatch(/\bpublic\b/);

  // G2: the function region is the first colon-delimited field of
  // x-vercel-id, matching geolocation() in @vercel/functions.
  const region = header(api, 'x-vercel-id').split(':')[0] ?? '';
  expect.soft(region, 'function region').toBe('fra1');

  // G7: the develop host is not indexable. Match the hostname, not a
  // substring, so a lookalike host does not take this branch.
  if (baseURL !== undefined) {
    const host = new URL(baseURL).hostname.toLowerCase();
    if (host === 'cf-future-of-work.vercel.app') {
      expect
        .soft(header(page, 'x-robots-tag'), 'staging noindex')
        .toContain('noindex');
    }
  }
});
