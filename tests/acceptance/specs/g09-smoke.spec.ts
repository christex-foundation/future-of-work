// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Exit Bar G9 (R-27) pieces that are observable without Privy or mail.
import { ac } from '../support/ac';
import { SEED } from '../support/data';
import { expect, test } from '../support/fixtures';

test.describe('G9 smoke', { tag: ['@public'] }, () => {
  test(`${ac('G9')} the home page returns 200`, async ({ request }) => {
    const response = await request.get('/');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type'] ?? '').toMatch(/text\/html/);
    const html = await response.text();
    expect(html.toLowerCase()).toContain('/earn');
    expect(html).not.toMatch(/prisma|internal server error/i);
  });

  test(`${ac('G9')} a seeded listing page returns 200`, async ({ request }) => {
    const response = await request.get(`/earn/listing/${SEED.openBounty.slug}`);
    expect(response.status()).toBe(200);
    const html = await response.text();
    expect(html).toContain(SEED.openBounty.title);
    expect(html).not.toMatch(/prisma|internal server error/i);
  });

  test(`${ac('G9')} a Cloudinary or same-origin image is served on the home page`, async ({
    request,
  }) => {
    const home = await request.get('/');
    const html = await home.text();
    const image =
      /https:\/\/res\.cloudinary\.com\/[^"'\\\s]+|\/_next\/image[^"'\\\s]*/.exec(
        html,
      );
    expect(image, 'home page references an image').toBeTruthy();
    const url = image?.[0] ?? '';
    const response = url.startsWith('http')
      ? await request.get(url)
      : await request.get(url);
    expect(response.status()).toBe(200);
  });
});
