// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { describe, expect, it } from 'vitest';

import { DEFAULT_OG_IMAGE } from '@/constants/ASSET_URL';
import {
  cloudinaryDeliveryUrl,
  ogShareImageUrl,
  prefersSaveData,
} from '@/lib/media-policy';

describe('prefersSaveData', () => {
  it('treats a Save-Data on header as a request to save data', () => {
    expect(prefersSaveData({ header: ' on ', connectionSaveData: false })).toBe(
      true,
    );
  });

  it('reads the Network Information saveData flag when the header is absent', () => {
    expect(
      prefersSaveData({
        header: undefined,
        connectionSaveData: true,
      }),
    ).toBe(true);
    expect(
      prefersSaveData({
        header: 'off',
        connectionSaveData: true,
      }),
    ).toBe(true);
    expect(
      prefersSaveData({
        header: undefined,
        connectionSaveData: false,
      }),
    ).toBe(false);
  });
});

describe('cloudinaryDeliveryUrl', () => {
  it('inserts f_auto,q_auto after /upload/ on a Cloudinary URL', () => {
    expect(
      cloudinaryDeliveryUrl(
        'https://res.cloudinary.com/demo/image/upload/assets/banner/banner',
      ),
    ).toBe(
      'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto/assets/banner/banner',
    );
  });

  it('does not duplicate transforms that are already present', () => {
    const src =
      'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto/v1/logo.png';
    expect(cloudinaryDeliveryUrl(src)).toBe(src);
  });

  it('uses the eco quality set when Save-Data is on', () => {
    expect(
      cloudinaryDeliveryUrl(
        'https://res.cloudinary.com/demo/image/upload/v1/hero.png',
        { saveData: true, extra: [] },
      ),
    ).toBe(
      'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto:eco,dpr_1/v1/hero.png',
    );
  });

  it('resolves a path against ASSET_URL', () => {
    expect(cloudinaryDeliveryUrl('/pfps/t1.webp')).toBe(
      'https://res.cloudinary.com/dgvnuwspr/image/upload/f_auto,q_auto/assets/pfps/t1.webp',
    );
  });
});

describe('ogShareImageUrl', () => {
  it('[AC:P9] adds f_auto, q_auto and a width to a Cloudinary og:image URL', () => {
    const url = ogShareImageUrl(
      'https://res.cloudinary.com/demo/image/upload/assets/og/og-home.png',
    );
    expect(url).toMatch(/f_auto/);
    expect(url).toMatch(/q_auto/);
    expect(url).toMatch(/[?/,]w_\d+|width=\d+/);
  });

  it('[AC:P9] leaves a non-Cloudinary share URL unchanged', () => {
    const src = 'http://localhost:3000/api/dynamic-og/listing?title=QA';
    expect(ogShareImageUrl(src)).toBe(src);
  });

  it('[AC:P9] applies delivery transforms to the kept home og/og.png public id', () => {
    expect(DEFAULT_OG_IMAGE.endsWith('/og/og.png')).toBe(true);
    const url = ogShareImageUrl(DEFAULT_OG_IMAGE);
    expect(url).toMatch(/f_auto/);
    expect(url).toMatch(/q_auto/);
    expect(url).toMatch(/[?/,]w_\d+|width=\d+/);
    expect(url).toContain('/og/og.png');
    expect(url).not.toContain('/st/og/');
  });
});
