// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { describe, expect, it } from 'vitest';

import {
  listingOgPath,
  metaContent,
  pngDimensions,
  publicCacheLifetimeSeconds,
  shareCardLeaks,
} from '../support/share-card';

function minimalPng(width: number, height: number): Buffer {
  const buf = Buffer.alloc(24);
  buf[0] = 0x89;
  buf[1] = 0x50;
  buf[2] = 0x4e;
  buf[3] = 0x47;
  buf[4] = 0x0d;
  buf[5] = 0x0a;
  buf[6] = 0x1a;
  buf[7] = 0x0a;
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return buf;
}

describe('share-card helpers', () => {
  it('reads PNG IHDR dimensions', () => {
    expect(pngDimensions(minimalPng(1200, 630))).toEqual({
      width: 1200,
      height: 630,
    });
    expect(pngDimensions(Buffer.from('not a png'))).toBeUndefined();
  });

  it('requires Cache-Control public with a lifetime above zero', () => {
    expect(
      publicCacheLifetimeSeconds(
        'public, s-maxage=60, stale-while-revalidate=600',
      ),
    ).toBe(60);
    expect(publicCacheLifetimeSeconds('public, max-age=120')).toBe(120);
    expect(publicCacheLifetimeSeconds('public, s-maxage=0')).toBeUndefined();
    expect(publicCacheLifetimeSeconds('no-store')).toBeUndefined();
    expect(publicCacheLifetimeSeconds('max-age=60')).toBeUndefined();
  });

  it('reads og meta content in either attribute order', () => {
    expect(
      metaContent(
        '<meta property="og:image" content="https://example.test/api/dynamic-og/listing?id=1" />',
        'og:image',
      ),
    ).toBe('https://example.test/api/dynamic-og/listing?id=1');
    expect(
      metaContent(
        '<meta content="1200" property="og:image:width" />',
        'og:image:width',
      ),
    ).toBe('1200');
  });

  it('flags unpublished titles and prisma error text', () => {
    expect(
      shareCardLeaks(Buffer.from('QA draft bounty'), 'QA draft bounty'),
    ).toEqual(['unpublished listing title']);
    expect(
      shareCardLeaks(Buffer.from('PrismaClientKnownRequestError'), 'other'),
    ).toEqual(['stack, database, or secret text']);
    expect(shareCardLeaks(minimalPng(1200, 630), 'QA draft bounty')).toEqual(
      [],
    );
  });

  it('builds the listing share-card path from an id', () => {
    expect(listingOgPath('00000000-0000-4000-a000-000000000040')).toBe(
      '/api/dynamic-og/listing?id=00000000-0000-4000-a000-000000000040',
    );
  });
});
