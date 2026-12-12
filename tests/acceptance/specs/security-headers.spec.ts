// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Exit Bar S7 (security headers and CSP), P12 (cache classes), G2 (function
// region), G7 (staging identity), H10 (/healthz headers).
import type { APIResponse } from '@playwright/test';
import { expect, test } from '../support/fixtures';
import { CSP_DEAD_HOSTS } from '@/lib/security-headers';
import { ac } from '../support/ac';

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

const ENFORCED_CSP_DIRECTIVES = [
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
  "object-src 'none'",
] as const;

function parseCspDirectives(csp: string): readonly string[] {
  return [
    ...new Set(
      csp
        .split(';')
        .map((part) => part.trim().replace(/\s+/g, ' '))
        .filter((part) => part.length > 0),
    ),
  ].sort();
}

async function fetchSurface(request: {
  get: (url: string) => Promise<APIResponse>;
}): Promise<{
  readonly page: APIResponse;
  readonly api: APIResponse;
  readonly health: APIResponse;
  readonly asset: APIResponse;
}> {
  const page = await request.get('/');
  const api = await request.get('/api/server-time');
  const health = await request.get('/healthz');
  const html = await page.text();
  const assetPath = /\/_next\/static\/[^"'\\\s]+\.(?:js|css)/.exec(html)?.[0];
  expect(assetPath, 'the home page links a static asset').toBeDefined();
  const asset = await request.get(assetPath ?? '/');
  return { page, api, health, asset };
}

function assertBaseline(label: string, response: APIResponse): void {
  expect
    .soft(header(response, 'strict-transport-security'), `${label} HSTS`)
    .toMatch(/max-age=31536000/);
  expect
    .soft(
      header(response, 'strict-transport-security'),
      `${label} HSTS subdomains`,
    )
    .toMatch(/includeSubDomains/i);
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

test.describe('security headers, cache, region', { tag: ['@public'] }, () => {
  for (const s7 of ['#120/S7', '#124/S7'] as const) {
    test(`${ac(s7)} R-20 headers are present on a page, an API route and a static asset`, async ({
      request,
    }) => {
      const { page, api, asset } = await fetchSurface(request);
      assertBaseline('page', page);
      assertBaseline('api', api);
      assertBaseline('asset', asset);
    });

    test(`${ac(s7)} enforced CSP is the four non-script directives, report-only script-src has no unsafe eval or inline, dead hosts are gone, CORS is not *`, async ({
      request,
    }) => {
      const { page, api } = await fetchSurface(request);
      const enforced = header(page, 'content-security-policy');
      expect
        .soft(parseCspDirectives(enforced), 'enforced CSP directives')
        .toEqual([...ENFORCED_CSP_DIRECTIVES]);
      const reportOnly = header(page, 'content-security-policy-report-only');
      expect
        .soft(reportOnly, 'page has Content-Security-Policy-Report-Only')
        .not.toBe('');
      const script = directive(reportOnly, 'script-src');
      expect.soft(script, 'report-only has a script-src').not.toBe('');
      const forbiddenScriptSrc = [
        `'unsafe-${'eval'}'`,
        `'unsafe-${'inline'}'`,
      ] as const;
      for (const token of forbiddenScriptSrc) {
        expect.soft(script, `script-src ${token}`).not.toContain(token);
      }
      for (const dead of CSP_DEAD_HOSTS) {
        expect.soft(reportOnly, `CSP names ${dead}`).not.toContain(dead);
      }
      expect
        .soft(header(api, 'access-control-allow-origin'), 'API CORS origin')
        .not.toBe('*');
    });
  }

  for (const p12 of ['#121/P12', '#134/P12'] as const) {
    test(`${ac(p12)} cache headers match the class of a static asset, HTML, API and healthz`, async ({
      request,
    }) => {
      const { page, api, health, asset } = await fetchSurface(request);
      const publicHtml = await request.get('/earn/signin');
      expect
        .soft(header(asset, 'cache-control'), 'static asset cache')
        .toMatch(/max-age=31536000.*immutable|immutable.*max-age=31536000/);
      expect
        .soft(header(publicHtml, 'cache-control'), 'public HTML cache')
        .toMatch(/s-maxage=60/);
      expect
        .soft(header(publicHtml, 'cache-control'), 'public HTML swr')
        .toMatch(/stale-while-revalidate=600/);
      expect
        .soft(header(health, 'cache-control'), 'healthz cache')
        .toContain('no-store');
      expect
        .soft(header(api, 'cache-control'), 'api cache not public')
        .not.toMatch(/\bpublic\b/);

      const html = await page.text();
      const cloudinary = /https:\/\/res\.cloudinary\.com\/[^"'\\\s]+/.exec(
        html,
      )?.[0];
      expect(cloudinary, 'home page references Cloudinary').toBeTruthy();
      if (cloudinary !== undefined) {
        const image = await request.get(cloudinary);
        expect(image.status(), 'Cloudinary asset').toBe(200);
        expect
          .soft(header(image, 'cache-control'), 'Cloudinary long-lived')
          .toMatch(/max-age=(?:[1-9]\d{6,}|\d{7,})|immutable/i);
      }

      const assetPath = /\/_next\/static\/[^"'\\\s]+\.(?:js|css)/.exec(
        html,
      )?.[0];
      expect(assetPath, 'the home page links a static asset').toBeDefined();
      const encodedHtml = await request.get('/earn/signin', {
        headers: { 'Accept-Encoding': 'br, gzip' },
      });
      const identityHtml = await request.get('/earn/signin', {
        headers: { 'Accept-Encoding': 'identity' },
      });
      const encodedAsset = await request.get(assetPath ?? '/', {
        headers: { 'Accept-Encoding': 'br, gzip' },
      });
      const identityAsset = await request.get(assetPath ?? '/', {
        headers: { 'Accept-Encoding': 'identity' },
      });
      expect
        .soft(header(encodedHtml, 'content-encoding'), 'HTML content-encoding')
        .toMatch(/\b(?:br|gzip)\b/i);
      expect
        .soft(
          header(identityHtml, 'content-encoding'),
          'HTML identity has no content-encoding',
        )
        .not.toMatch(/\b(?:br|gzip)\b/i);
      expect
        .soft(
          header(encodedAsset, 'content-encoding'),
          'static content-encoding',
        )
        .toMatch(/\b(?:br|gzip)\b/i);
      expect
        .soft(
          header(identityAsset, 'content-encoding'),
          'static identity has no content-encoding',
        )
        .not.toMatch(/\b(?:br|gzip)\b/i);
    });
  }

  test(`${ac('G2')} the function region on an API route is fra1`, async ({
    request,
  }) => {
    const { api } = await fetchSurface(request);
    const fields = header(api, 'x-vercel-id')
      .split(':')
      .map((part) => part.trim())
      .filter((part) => part.length > 0);
    expect(fields, 'function region').toContain('fra1');
  });

  test(`${ac('G7')} the develop host is not indexable`, async ({
    request,
    baseURL,
  }) => {
    const { page } = await fetchSurface(request);
    if (baseURL === undefined) {
      return;
    }
    const host = new URL(baseURL).hostname.toLowerCase();
    if (host !== 'cf-future-of-work.vercel.app') {
      test.skip(
        true,
        'skipped: G7 noindex is asserted on the develop host only',
      );
      return;
    }
    expect(header(page, 'x-robots-tag'), 'staging noindex').toContain(
      'noindex',
    );
  });
});
