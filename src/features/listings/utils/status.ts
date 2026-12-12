import { calculateTotalPrizes } from '@/features/listing-builder/utils/rewards';

import type { Listing, ListingWithSubmissions } from '../types';
import { isDeadlineOver } from './deadline';

export const getListingDraftStatus = (
  status: string | undefined,
  isPublished: boolean | undefined,
) => {
  if (status === 'CLOSED') return 'CLOSED';
  if (status === 'REVIEW') return 'REVIEW';
  if (status === 'VERIFYING') return 'VERIFYING';
  if (status === 'VERIFY_FAIL') return 'VERIFY_FAIL';
  if (isPublished) return 'PUBLISHED';
  return 'DRAFT';
};

/**
 * User-facing listing type. Internal `bounty` is shown as Paid task (spec Q1).
 */
export const LISTING_TYPE_LABELS = {
  bounty: 'Paid task',
  project: 'Project',
} as const;

/**
 * Label for a listing type on cards, badges, and page headers.
 * Unknown types return undefined so callers can pick their own fallback.
 */
export const getListingTypeLabel = (type: string): string | undefined => {
  if (type === 'project') return LISTING_TYPE_LABELS.project;
  if (type === 'bounty') return LISTING_TYPE_LABELS.bounty;
  return undefined;
};

export const getListingStatus = (
  listing: Listing | ListingWithSubmissions | any,
) => {
  if (!listing) return 'Draft';

  const listingStatus = getListingDraftStatus(
    listing?.status,
    listing?.isPublished,
  );
  const hasDeadlinePassed = isDeadlineOver(listing?.deadline || '');
  const totalWinnerRanks = calculateTotalPrizes(
    listing?.rewards ?? {},
    listing?.maxBonusSpots || 0,
  );

  if (listingStatus === 'VERIFYING') return 'Under Verification';
  if (listingStatus === 'VERIFY_FAIL') return 'Verification Failed';
  if (listingStatus === 'DRAFT') {
    if (!listing?.publishedAt) return 'Draft';
    else return 'Unpublished';
  }
  switch (listingStatus) {
    case 'CLOSED':
      return 'Closed';
    case 'REVIEW':
    case 'PUBLISHED':
      if (!hasDeadlinePassed && !listing?.isWinnersAnnounced)
        return 'In Progress';
      if (!listing?.isWinnersAnnounced) return 'In Review';
      if (
        listing?.isWinnersAnnounced &&
        listing?.totalPaymentsMade !== totalWinnerRanks &&
        listing?.isFndnPaying
      )
        return 'Fndn to Pay';
      if (
        listing?.isWinnersAnnounced &&
        listing?.totalPaymentsMade !== totalWinnerRanks
      )
        return 'Payment Pending';
      if (
        listing?.isWinnersAnnounced &&
        listing.totalPaymentsMade > 0 &&
        listing?.totalPaymentsMade === totalWinnerRanks
      )
        return 'Completed';
      return 'In Review';
    default:
      return 'Draft';
  }
};
