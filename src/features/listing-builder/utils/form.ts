import { z } from 'zod';

import type { BountyType, CompensationType } from '@/prisma/enums';
import { dayjs } from '@/utils/dayjs';

import type { Listing } from '@/features/listings/types';

import type { GeneratedListingData } from '../atoms';
import { DEADLINE_FORMAT } from '../constants';
import type { ListingFormData } from '../types';
import { createListingFormSchema } from '../types/schema';
import { BRIEF_SCAFFOLD_HTML } from './brief';
import { calculateTotalRewardsForPodium } from './rewards';

type CleanedTemplate = {
  [K in keyof Listing]?: Listing[K] | undefined;
} & {
  color?: string | undefined;
  emoji?: string | undefined;
  Bounties?: string | undefined;
};

interface ListingDefaults {
  isGod: boolean;
  isEditing: boolean;
  isST: boolean;
  type?: BountyType | 'hackathon';
  generatedListing?: GeneratedListingData;
}

export const listingCopyForDuplicate = (listing: Listing): Listing => {
  const copy: Listing = {
    ...listing,
    title: `${listing.title} (copy)`,
    slug: '',
    isPublished: false,
    status: 'OPEN',
  };
  delete copy.publishedAt;
  delete copy.id;
  delete copy.deadline;
  return copy;
};

export const getListingDefaults = ({
  isGod,
  isEditing,
  isST,
  type = 'bounty',
  generatedListing,
}: ListingDefaults) => {
  const schema = createListingFormSchema({
    isGod,
    isEditing,
    isST,
  });

  // Get the inner schema by unwrapping the ZodEffects
  const getInnerSchema = (schema: z.ZodTypeAny): z.ZodObject<any> => {
    if (schema instanceof z.ZodEffects) {
      return getInnerSchema(schema.innerType());
    }
    return schema as z.ZodObject<any>;
  };

  const innerSchema = getInnerSchema(schema);
  const shape = innerSchema.shape;

  const defaults: Record<string, any> = {};

  for (const [key, value] of Object.entries(shape)) {
    const zodValue = value as z.ZodTypeAny;

    if (zodValue instanceof z.ZodDefault) {
      defaults[key] = zodValue._def.defaultValue();
    } else if (zodValue instanceof z.ZodOptional) {
      if (zodValue._def.innerType instanceof z.ZodObject) {
        defaults[key] = {};
      } else if (zodValue._def.innerType instanceof z.ZodArray) {
        defaults[key] = [];
      } else if (zodValue._def.innerType instanceof z.ZodString) {
        defaults[key] = '';
      } else if (zodValue._def.innerType instanceof z.ZodBoolean) {
        defaults[key] = false;
      } else {
        defaults[key] = undefined;
      }
    } else if ('defaultValue' in zodValue._def) {
      defaults[key] = zodValue._def.defaultValue;
    } else {
      if (zodValue instanceof z.ZodObject) {
        defaults[key] = {};
      } else if (zodValue instanceof z.ZodArray) {
        defaults[key] = [];
      } else if (zodValue instanceof z.ZodString) {
        defaults[key] = '';
      } else {
        defaults[key] = undefined;
      }
    }
  }

  defaults['type'] = (type as string) === 'hackathon' ? 'bounty' : type;
  defaults['isFndnPaying'] = false;

  // Seed a brand-new brief with the three section headings so companies open a
  // structured document instead of a blank box. Templates and AI-generate
  // (below) still override this; edit/duplicate never reach this function.
  if (!defaults['description']) {
    defaults['description'] = BRIEF_SCAFFOLD_HTML;
  }

  if (generatedListing) {
    if (generatedListing.type) {
      defaults['type'] = generatedListing.type;
    }
    if (generatedListing.description) {
      defaults['description'] = generatedListing.description;
    }
    if (generatedListing.title) {
      defaults['title'] = generatedListing.title;
    }
    if (generatedListing.token) {
      defaults['token'] = generatedListing.token;
    }
    if (generatedListing.rewards) {
      defaults['compensationType'] = generatedListing.rewards.compensationType;
      const generatedCompensationType =
        generatedListing.rewards.compensationType;
      if (generatedCompensationType === 'fixed') {
        defaults['rewards'] = generatedListing.rewards.rewards;
        defaults['maxBonusSpots'] = generatedListing.rewards.maxBonusSpots || 0;
        const totalReward = calculateTotalRewardsForPodium(
          generatedListing.rewards.rewards || {},
          generatedListing.rewards.maxBonusSpots || 0,
        );
        defaults['rewardAmount'] = totalReward;
      } else if (generatedCompensationType === 'range') {
        defaults['minRewardAsk'] =
          generatedListing.rewards.minRewardAsk || null;
        defaults['maxRewardAsk'] =
          generatedListing.rewards.maxRewardAsk || null;
      }
    }
    if (generatedListing.skills) {
      defaults['skills'] = generatedListing.skills;
    }
    if (generatedListing.eligibilityQuestions) {
      defaults['eligibility'] = generatedListing.eligibilityQuestions;
    }
  }

  return defaults as ListingFormData;
};

function isEmptyTemplateValue(value: unknown): boolean {
  if (value === null || value === undefined) {
    return true;
  }
  if (typeof value === 'string') {
    return value.trim() === '';
  }
  if (Array.isArray(value)) {
    return value.length === 0;
  }
  if (typeof value === 'object') {
    return Object.keys(value).length === 0;
  }
  return false;
}

function filledValue<T>(candidate: T | null | undefined, fallback: T): T {
  return isEmptyTemplateValue(candidate) ? fallback : (candidate as T);
}

function commitmentDateFromDeadline(
  deadline: string | undefined,
): string | undefined {
  if (!deadline || deadline.trim() === '') {
    return undefined;
  }
  return dayjs(deadline)
    .add(14, 'day')
    .endOf('day')
    .format(DEADLINE_FORMAT)
    .replace('Z', '');
}

/**
 * Applies a listing template onto the in-progress form. Keeps the draft's
 * identity (`id`, `slug`) and timing (`deadline`, region, visibility). Takes
 * the template's brief and payout when those fields are filled, so a seeded
 * template can be published after only changing the title.
 */
export const cleanTemplate = (
  template: Listing,
  prevValues: ListingFormData,
): CleanedTemplate => {
  const reTemplate: CleanedTemplate = { ...template } as any;

  reTemplate.templateId = template.id;
  reTemplate.id = prevValues.id || undefined;
  reTemplate.slug = prevValues.slug;
  reTemplate.title = filledValue(template.title, prevValues.title);
  reTemplate.description = filledValue(
    template.description,
    prevValues.description,
  );
  reTemplate.skills = filledValue(template.skills, prevValues.skills);
  reTemplate.rewards = filledValue(
    template.rewards,
    prevValues.rewards ?? undefined,
  );
  reTemplate.rewardAmount =
    template.rewardAmount ?? prevValues.rewardAmount ?? undefined;
  reTemplate.minRewardAsk =
    template.minRewardAsk ?? prevValues.minRewardAsk ?? undefined;
  reTemplate.maxRewardAsk =
    template.maxRewardAsk ?? prevValues.maxRewardAsk ?? undefined;
  reTemplate.maxBonusSpots =
    template.maxBonusSpots ?? prevValues.maxBonusSpots ?? undefined;
  reTemplate.compensationType = filledValue(
    template.compensationType,
    prevValues.compensationType,
  );
  reTemplate.token = filledValue(template.token, prevValues.token);
  reTemplate.pocSocials = filledValue(
    template.pocSocials,
    prevValues.pocSocials,
  );

  reTemplate.deadline = filledValue(
    prevValues.deadline,
    dayjs().add(7, 'day').endOf('day').format(DEADLINE_FORMAT).replace('Z', ''),
  );
  reTemplate.commitmentDate =
    filledValue(prevValues.commitmentDate, '') ||
    commitmentDateFromDeadline(reTemplate.deadline) ||
    undefined;
  reTemplate.region = prevValues.region;
  reTemplate.isPrivate = prevValues.isPrivate;
  reTemplate.agentAccess = prevValues.agentAccess;
  reTemplate.isFndnPaying = prevValues.isFndnPaying;
  reTemplate.isPro = prevValues.isPro;
  reTemplate.eligibility = (prevValues.eligibility as any) || undefined;

  delete reTemplate.isFeatured;
  delete reTemplate.isActive;
  delete reTemplate.isArchived;
  delete reTemplate.applicationType;
  delete reTemplate.isPublished;
  delete reTemplate.pocId;
  delete reTemplate.publishedAt;
  delete reTemplate.requirements;
  delete reTemplate.sponsorId;
  delete reTemplate.color;
  delete reTemplate.emoji;
  delete reTemplate.Bounties;

  return reTemplate;
};

export function transformListingToFormListing(
  listing: Listing,
  isST = false,
): ListingFormData {
  return {
    id: listing.id,
    deadline:
      listing.deadline ||
      dayjs()
        .add(7, 'day')
        .endOf('day')
        .format(DEADLINE_FORMAT)
        .replace('Z', ''),
    commitmentDate:
      listing.commitmentDate ||
      dayjs(
        listing.deadline ||
          dayjs()
            .add(7, 'day')
            .endOf('day')
            .format(DEADLINE_FORMAT)
            .replace('Z', ''),
      )
        .add(14, 'day')
        .endOf('day')
        .format(DEADLINE_FORMAT)
        .replace('Z', ''),
    slug: listing.slug || '',
    type: (listing.type || 'bounty') as ListingFormData['type'],
    title: listing.title || '',
    description: listing.description || '',
    eligibility: listing.eligibility as any,
    region: listing.region || 'Global',
    rewards: listing.rewards as any,
    compensationType: listing.compensationType as CompensationType,
    rewardAmount: listing.rewardAmount,
    maxBonusSpots: listing.maxBonusSpots,
    maxRewardAsk: listing.maxRewardAsk,
    minRewardAsk: listing.minRewardAsk,
    pocSocials: listing.pocSocials || '',
    token: listing.token || (isST ? 'USDG' : 'USDC'),
    isFndnPaying: listing.isFndnPaying || false,
    skills: listing.skills || [],
    status: listing.status,
    isPrivate: listing.isPrivate || false,
    isPro: listing.isPro || false,
    agentAccess: listing.agentAccess || 'HUMAN_ONLY',
    templateId: listing.templateId,
    sponsorId: listing.sponsorId,
    isPublished: listing.isPublished,
    isFeatured: listing.isFeatured || false,
    publishedAt: listing.publishedAt,
    totalPaymentsMade: listing.totalPaymentsMade,
    isWinnersAnnounced: listing.isWinnersAnnounced,
    totalWinnersSelected: listing.totalWinnersSelected,
    referredBy: listing.referredBy,
  };
}

export const refineReadyListing = (listing: ListingFormData) => {
  if (listing.type !== 'project') {
    listing.compensationType = 'fixed';
    listing.maxRewardAsk = null;
    listing.minRewardAsk = null;
  } else {
    listing.maxBonusSpots = 0;
    if (listing.compensationType !== 'fixed') {
      listing.rewards = null;
      listing.rewardAmount = null;
    } else {
      listing.rewards = { 1: listing.rewardAmount || 0 };
    }
    if (listing.compensationType !== 'range') {
      listing.minRewardAsk = null;
      listing.maxRewardAsk = null;
    }
  }
  if (listing.deadline) {
    if (!listing.deadline.endsWith('Z'))
      listing.deadline += dayjs().format('Z');
  }

  if (listing.commitmentDate) {
    if (!listing.commitmentDate.endsWith('Z'))
      listing.commitmentDate += dayjs().format('Z');
  }
  return listing;
};
