// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { describe, expect, it } from 'vitest';

import type { Listing } from '@/features/listings/types';
import {
  submissionFormDefaultValues,
  submissionSchema,
} from '@/features/listings/utils/submissionFormSchema';

const bountyListing: Listing = {
  id: 'listing-1',
  type: 'bounty',
  compensationType: 'fixed',
  eligibility: [],
  minRewardAsk: 0,
  maxRewardAsk: 0,
};

const projectListing: Listing = {
  id: 'listing-2',
  type: 'project',
  compensationType: 'fixed',
  eligibility: [
    { order: 1, question: 'Why you?', type: 'text', optional: false },
  ],
  minRewardAsk: 0,
  maxRewardAsk: 0,
};

describe('bounty submission form', () => {
  it('[AC:BOUNTY-SUB-1] typeform defaults keep a link field so the bounty URL survives later steps', () => {
    const values = submissionFormDefaultValues(bountyListing, null);
    expect(values.link).toBe('');
    expect(values.tweet).toBe('');
  });

  it('[AC:BOUNTY-SUB-1] a host-only URL from the https addon is a valid bounty submission link', () => {
    const result = submissionSchema(bountyListing, 0, 0, null).safeParse({
      link: 'example.com/qa-submission',
      tweet: '',
      otherInfo: 'Synthetic QA submission.',
      eligibilityAnswers: [],
      ask: null,
      telegram: null,
    });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.link).toBe('https://example.com/qa-submission');
  });

  it('a project application does not require a submission link', () => {
    const result = submissionSchema(projectListing, 0, 0, null).safeParse({
      link: '',
      tweet: '',
      otherInfo: '',
      eligibilityAnswers: [{ question: 'Why you?', answer: 'I can do it.' }],
      ask: null,
      telegram: 'qa_talent_1',
    });

    expect(result.success).toBe(true);
  });
});
