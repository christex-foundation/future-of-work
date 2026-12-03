import { describe, expect, it } from 'vitest';

import {
  draftTypeIsRejected,
  liveListingType,
} from '@/features/listings/utils/listing-type-filter';

describe('liveListingType', () => {
  it('keeps bounty and project filters', () => {
    expect(liveListingType('bounty')).toBe('bounty');
    expect(liveListingType('project')).toBe('project');
  });

  it('uses bounty and project when the requested type is hackathon', () => {
    expect(liveListingType('hackathon')).toEqual({
      in: ['bounty', 'project'],
    });
    expect(liveListingType(undefined)).toEqual({
      in: ['bounty', 'project'],
    });
  });
});

describe('draftTypeIsRejected', () => {
  it('rejects a new hackathon draft and a retype onto hackathon', () => {
    expect(draftTypeIsRejected('hackathon', undefined)).toBe(true);
    expect(draftTypeIsRejected('hackathon', 'bounty')).toBe(true);
  });

  it('keeps an existing hackathon draft and accepts bounty', () => {
    expect(draftTypeIsRejected('hackathon', 'hackathon')).toBe(false);
    expect(draftTypeIsRejected('bounty', undefined)).toBe(false);
  });
});
