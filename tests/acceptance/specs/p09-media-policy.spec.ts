// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// P9: Cloudinary URLs carry f_auto, q_auto and a width.
import { expect, test } from '../support/fixtures';
import { ac } from '../support/ac';

const CLOUDINARY = /https:\/\/res\.cloudinary\.com\/[^"'\\\s]+/g;

test(`${ac('P9')} Cloudinary URLs on public pages carry f_auto, q_auto and a width`, {
  tag: ['@public'],
}, async ({ request }) => {
  const html = await (await request.get('/')).text();
  const urls = html.match(CLOUDINARY) ?? [];
  expect(urls.length, 'home page references Cloudinary').toBeGreaterThan(0);
  for (const url of urls) {
    expect(url, `${url} f_auto`).toMatch(/f_auto/);
    expect(url, `${url} q_auto`).toMatch(/q_auto/);
    expect(url, `${url} width`).toMatch(/[?/,]w_\d+|width=\d+/);
  }
});
