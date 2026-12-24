// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { describe, expect, it } from 'vitest';

import type { Listing } from '@/features/listings/types';

import {
  analyzeBrief,
  missingBriefSections,
  QA_TEMPLATE_BRIEF_HTML,
} from './brief';
import { cleanTemplate, getListingDefaults } from './form';

const TEMPLATE_SKILLS: Listing['skills'] = [
  { skills: 'Frontend', subskills: ['React'] },
];

function qaBountyTemplate(): Listing {
  return {
    id: 'qa-template-bounty-id',
    title: 'QA bounty template',
    slug: 'qa-template-bounty',
    type: 'bounty',
    description: QA_TEMPLATE_BRIEF_HTML,
    skills: TEMPLATE_SKILLS,
    token: 'USDC',
    rewardAmount: 500,
    rewards: { 1: 500 },
    compensationType: 'fixed',
    pocSocials: 'qa-poc@example.com',
    maxBonusSpots: 0,
  };
}

describe('cleanTemplate', () => {
  it('[AC:#242/I242-8] keeps template payout, brief, and poc so a paid task can publish after a title edit', () => {
    const defaults = getListingDefaults({
      isGod: false,
      isEditing: false,
      isST: false,
      type: 'bounty',
    });
    const applied = cleanTemplate(qaBountyTemplate(), {
      ...defaults,
      rewards: undefined,
      rewardAmount: undefined,
      pocSocials: '',
      commitmentDate: '',
    });

    expect(applied.templateId).toBe('qa-template-bounty-id');
    expect(applied.title).toBe('QA bounty template');
    expect(applied.type).toBe('bounty');
    expect(applied.rewards).toEqual({ 1: 500 });
    expect(applied.rewardAmount).toBe(500);
    expect(applied.skills).toEqual(TEMPLATE_SKILLS);
    expect(applied.pocSocials).toBe('qa-poc@example.com');
    expect(applied.description).toBe(QA_TEMPLATE_BRIEF_HTML);
    expect(applied.commitmentDate).toBeTruthy();
    expect(missingBriefSections(analyzeBrief(applied.description))).toEqual([]);
  });

  it('does not fall back to an empty form payout when the template has rewards', () => {
    const defaults = getListingDefaults({
      isGod: false,
      isEditing: false,
      isST: false,
      type: 'bounty',
    });
    const applied = cleanTemplate(qaBountyTemplate(), {
      ...defaults,
      rewards: undefined,
      rewardAmount: null,
    });

    expect(applied.rewards).toEqual({ 1: 500 });
    expect(applied.rewardAmount).toBe(500);
  });

  it('keeps the in-progress draft identity and deadline', () => {
    const defaults = getListingDefaults({
      isGod: false,
      isEditing: false,
      isST: false,
      type: 'bounty',
    });
    const applied = cleanTemplate(qaBountyTemplate(), {
      ...defaults,
      id: 'draft-1',
      slug: 'draft-slug',
      deadline: '2026-12-31T23:59:59.999',
    });

    expect(applied.id).toBe('draft-1');
    expect(applied.slug).toBe('draft-slug');
    expect(applied.deadline).toBe('2026-12-31T23:59:59.999');
  });
});
