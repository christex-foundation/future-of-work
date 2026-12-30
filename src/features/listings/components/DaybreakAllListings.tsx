// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { useMemo } from 'react';

import { EmptySection } from '@/components/shared/EmptySection';
import { useAuth } from '@/features/auth/use-auth';
import { DaybreakBountyCard } from '@/features/stfun/components/daybreak/DaybreakBountyCard';
import { useServerTimeSync } from '@/hooks/use-server-time';

import type { ListingCategory } from '../hooks/useListings';
import { useListings } from '../hooks/useListings';
import { useListingsFilterCount } from '../hooks/useListingsFilterCount';
import { useListingState } from '../hooks/useListingState';
import { toLiveBounty } from '../utils/toLiveBounty';
import { DaybreakBrowseHeader } from './DaybreakBrowseHeader';
import { ListingCardSkeleton } from './ListingCardSkeleton';

const SKELETON_COUNT = 6;
const skeletonArray = Array.from({ length: SKELETON_COUNT }, (_, i) => i);

export interface DaybreakAllListingsProps {
  readonly potentialSession: boolean;
}

export const DaybreakAllListings = ({
  potentialSession,
}: DaybreakAllListingsProps) => {
  const { serverTime } = useServerTimeSync();
  const { authenticated, ready } = useAuth();

  const { data: categoryCounts, isLoading: countsLoading } =
    useListingsFilterCount({
      context: 'all',
      tab: 'all',
      status: 'open',
      authenticated,
    });

  const optimalDefaultCategory = useMemo((): ListingCategory => {
    if (countsLoading || !categoryCounts) {
      return potentialSession || (ready && authenticated) ? 'For You' : 'All';
    }

    const forYouCount = categoryCounts['For You'] || 0;

    if ((potentialSession || (ready && authenticated)) && forYouCount > 2) {
      return 'For You';
    }

    return 'All';
  }, [categoryCounts, countsLoading, potentialSession, authenticated, ready]);

  const {
    activeTab,
    activeCategory,
    activeStatus,
    activeSortBy,
    activeOrder,
    handleTabChange,
    handleCategoryChange,
    handleSortChange,
  } = useListingState({
    defaultCategory: optimalDefaultCategory,
  });

  const {
    data: listings,
    isLoading,
    error,
  } = useListings({
    context: 'all',
    tab: activeTab,
    category: activeCategory,
    status: activeStatus,
    sortBy: activeSortBy,
    order: activeOrder,
    authenticated,
  });

  const renderContent = () => {
    if (isLoading) {
      return (
        <div className="cover-mosaic">
          {skeletonArray.map((index) => (
            <ListingCardSkeleton key={index} />
          ))}
        </div>
      );
    }

    if (error) {
      return (
        <EmptySection
          title="Error loading listings"
          message="Please refresh the page and try again."
        />
      );
    }

    if (!listings?.length) {
      return (
        <EmptySection
          title="No opportunities found"
          message="We don't have any relevant opportunities for the current filters."
        />
      );
    }

    return (
      <div className="cover-mosaic">
        {listings.map((listing, index) => (
          <DaybreakBountyCard
            key={listing.id}
            bounty={toLiveBounty(listing, serverTime())}
            featured={index === 0}
          />
        ))}
      </div>
    );
  };

  return (
    <div className="mb-12">
      <DaybreakBrowseHeader
        activeTab={activeTab}
        onTabChange={handleTabChange}
        activeCategory={activeCategory}
        onCategoryChange={handleCategoryChange}
        activeSortBy={activeSortBy}
        activeOrder={activeOrder}
        onSortChange={handleSortChange}
        resultCount={!isLoading && !error ? listings?.length : undefined}
      />
      <div className="mt-8">{renderContent()}</div>
    </div>
  );
};
