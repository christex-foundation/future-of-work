// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { prisma } from '@/prisma';

const LISTING_OG_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ListingOgFields = {
  readonly title: string;
  readonly type: string;
  readonly token: string | null;
  readonly rewardAmount: number | null;
  readonly compensationType: string;
  readonly minRewardAsk: number | null;
  readonly maxRewardAsk: number | null;
  readonly sponsor: {
    readonly name: string;
    readonly logo: string | null;
    readonly isVerified: boolean;
  } | null;
};

export function isListingOgId(id: string): boolean {
  return LISTING_OG_ID.test(id);
}

/**
 * Public listing-page fields for a published listing. Malformed,
 * missing, and unpublished ids return null so the handler can 404
 * without fingerprinting a draft.
 */
export async function findPublishedListingOg(
  id: string,
): Promise<ListingOgFields | null> {
  if (!isListingOgId(id)) {
    return null;
  }
  return prisma.bounties.findFirst({
    where: { id, isPublished: true },
    select: {
      title: true,
      type: true,
      token: true,
      rewardAmount: true,
      compensationType: true,
      minRewardAsk: true,
      maxRewardAsk: true,
      sponsor: {
        select: { name: true, logo: true, isVerified: true },
      },
    },
  });
}
