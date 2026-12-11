// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { createElement } from 'react';
import { ImageResponse } from 'next/og';
import { describe, expect, it } from 'vitest';

import { loadOgFont } from '@/utils/ogHelpers';

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

describe('OG Inter woff in next/og', () => {
  it('[AC:J12] ImageResponse renders a PNG with bundled Inter woff', async () => {
    const data = await loadOgFont('Inter:wght@500', 'Hello');
    expect(Buffer.from(data.slice(0, 4)).toString('ascii')).toBe('wOFF');
    const image = new ImageResponse(
      createElement(
        'div',
        { style: { fontFamily: 'Medium', fontSize: 24 } },
        'Hello',
      ),
      {
        width: 1200,
        height: 630,
        fonts: [{ name: 'Medium', data, style: 'normal' }],
      },
    );
    const body = Buffer.from(await image.arrayBuffer());
    expect(body.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
    expect(body.readUInt32BE(16)).toBe(1200);
    expect(body.readUInt32BE(20)).toBe(630);
  });
});
