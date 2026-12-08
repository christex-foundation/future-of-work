// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// J12 Health check, sitemap, share images. F-64, F-77.
// Security headers are one test in security-headers.spec.ts.
import { REMOVED_URLS, SEED } from '../support/data';
import { expect, test } from '../support/fixtures';

test.describe('J12 platform', () => {
  test('/healthz is healthy, reports the deployed commit and is not cached @public', async ({
    request,
  }) => {
    const response = await request.get('/healthz');
    expect(response.status()).toBe(200);
    const body = (await response.json()) as { status: string; version: string };
    expect(body.status).toBe('ok');
    expect(body.version).toMatch(/^[0-9a-f]{40}$/);
    expect(response.headers()['cache-control']).toContain('no-store');
  });

  test('removed URLs 404 or redirect to a kept page @public', async ({
    request,
  }) => {
    for (const path of REMOVED_URLS) {
      const response = await request.get(path, { maxRedirects: 0 });
      expect([301, 302, 307, 308, 404], path).toContain(response.status());
      if (response.status() !== 404) {
        const location = response.headers().location ?? '';
        expect(location, path).not.toBe('');
        const target = await request.get(location, { maxRedirects: 0 });
        expect(target.status(), `${path} -> ${location}`).toBe(200);
      }
    }
  });

  test('share images render for a listing, a talent and a skill @public', async ({
    request,
  }) => {
    const urls = [
      `/api/dynamic-og/listing?title=${encodeURIComponent(SEED.openBounty.title)}&type=bounty`,
      `/api/dynamic-og/talent?name=QA%20Talent&username=${SEED.talentUsernames[0]}`,
      '/api/dynamic-og/skill?skill=Frontend',
    ];
    for (const url of urls) {
      const response = await request.get(url);
      expect(response.status(), url).toBe(200);
      expect(response.headers()['content-type'], url).toMatch(/^image\//);
    }
  });

  test('the sitemap lists only kept pages when the deployment serves one @public', async ({
    request,
  }) => {
    const response = await request.get('/sitemap.xml');
    test.skip(
      response.status() === 404,
      'the sitemap is production-only in code; read it on the tagged production build',
    );
    const text = await response.text();
    for (const removed of ['/earn/grants', '/earn/hackathon', '/earn/feed']) {
      expect(text).not.toContain(removed);
    }
  });
});
