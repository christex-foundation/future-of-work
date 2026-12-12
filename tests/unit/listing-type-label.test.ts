// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { describe, expect, it } from 'vitest';

import {
  cleanTemplate,
  getListingDefaults,
} from '@/features/listing-builder/utils/form';
import type { Listing } from '@/features/listings/types';
import {
  getListingTypeLabel,
  LISTING_TYPE_LABELS,
} from '@/features/listings/utils/status';
import { TYPE_LABELS } from '@/features/listings/utils/toLiveBounty';

describe('listing type labels', () => {
  it('[AC:#242/I242-8] a template-created paid task is labelled Paid task', () => {
    const defaults = getListingDefaults({
      isGod: false,
      isEditing: false,
      isST: false,
      type: 'bounty',
    });
    const template: Listing = {
      id: 'qa-template-bounty-id',
      title: 'QA bounty template',
      slug: 'qa-template-bounty',
      type: 'bounty',
    };

    const applied = cleanTemplate(template, defaults);

    expect(applied.type).toBe('bounty');
    expect(getListingTypeLabel(applied.type ?? '')).toBe('Paid task');
    expect(TYPE_LABELS[applied.type ?? 'bounty']).toBe('Paid task');
    expect(LISTING_TYPE_LABELS.bounty).toBe('Paid task');
  });
});
