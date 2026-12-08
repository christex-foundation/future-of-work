// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { describe, expect, it } from 'vitest';

import { listingCopyForDuplicate } from '@/features/listing-builder/utils/form';
import { omitUndefined } from '@/features/listing-builder/utils/omit-undefined';

describe('omitUndefined', () => {
  it('drops undefined keys and keeps null', () => {
    expect(
      omitUndefined({
        slug: 'hello',
        id: undefined,
        count: null,
      }),
    ).toEqual({ slug: 'hello', count: null });
  });
});

describe('listingCopyForDuplicate', () => {
  it('clears identity fields by omitting the keys', () => {
    const copy = listingCopyForDuplicate({
      id: 'listing-1',
      title: 'Hello',
      slug: 'hello',
      publishedAt: '2026-01-01T00:00:00.000Z',
      deadline: '2026-01-08T00:00:00.000Z',
      isPublished: true,
      status: 'OPEN',
    });

    expect('id' in copy).toBe(false);
    expect('publishedAt' in copy).toBe(false);
    expect('deadline' in copy).toBe(false);
    expect(copy.title).toBe('Hello (copy)');
    expect(copy.slug).toBe('');
    expect(copy.isPublished).toBe(false);
    expect(copy.status).toBe('OPEN');
  });
});
