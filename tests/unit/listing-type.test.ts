import { describe, expect, it } from 'vitest';

import { createListingFormSchema } from '@/features/listing-builder/types/schema';
import { getListingDefaults } from '@/features/listing-builder/utils/form';

const DAY_MS = 24 * 60 * 60 * 1000;

function bountyPayload(type: string): Record<string, unknown> {
  const deadline = new Date(Date.now() + 7 * DAY_MS);
  const commitmentDate = new Date(deadline.getTime() + 7 * DAY_MS);
  return {
    title: 'Write a launch thread',
    slug: 'write-a-launch-thread',
    pocSocials: 'founder@example.com',
    description: '<p>Write a launch thread for our new release.</p>',
    type,
    deadline: deadline.toISOString(),
    commitmentDate: commitmentDate.toISOString(),
    skills: [{ skills: 'Frontend', subskills: ['React'] }],
    compensationType: 'fixed',
    rewardAmount: 1000,
    rewards: { 1: 1000 },
  };
}

describe('createListingFormSchema type', () => {
  const schema = createListingFormSchema({
    isGod: false,
    isEditing: false,
    isST: false,
  });

  it('accepts a complete bounty', () => {
    const result = schema.safeParse(bountyPayload('bounty'));

    expect(result.success).toBe(true);
  });

  it('seeds a bounty when the new-listing link asks for hackathon', () => {
    const defaults = getListingDefaults({
      isGod: false,
      isEditing: false,
      isST: false,
      type: 'hackathon',
    });

    expect(defaults.type).toBe('bounty');
  });

  it('rejects hackathon as a listing type', () => {
    const result = schema.safeParse(bountyPayload('hackathon'));

    expect(result.success).toBe(false);
    expect(result.error?.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: ['type'],
          message: 'That listing type is not available',
        }),
      ]),
    );
  });
});
