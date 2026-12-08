import { useQuery, useQueryClient } from '@tanstack/react-query';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import { useEffect } from 'react';
import { toast } from 'sonner';

import { useAuth } from '@/features/auth/use-auth';
import { ErrorSection } from '@/components/shared/ErrorSection';
import { Default } from '@/layouts/Default';
import { Meta } from '@/layouts/Meta';
import { useUser } from '@/store/user';
import { Header } from '@/features/navbar/components/Header';
import { useAutoSwitchSponsor } from '@/features/sponsor-dashboard/hooks/use-auto-switch-sponsor';
import { sponsorDashboardListingQuery } from '@/features/sponsor-dashboard/queries/listing';

const Login = dynamic(
  () =>
    import('@/features/auth/components/login-lazy').then(
      (mod) => mod.LoginLazy,
    ),
  { ssr: false },
);

import { AUTO_GENERATE_STORAGE_KEY } from '../constants';
import { ListingBuilderProvider } from './ListingBuilderProvider';
import { ListingBuilderSkeleton } from './ListingBuilderSkeleton';

interface ListingBuilderLayout {
  route: 'new' | 'edit' | 'duplicate';
  slug?: string;
}

export function ListingBuilder({ route, slug }: ListingBuilderLayout) {
  const { user, isLoading: isUserLoading } = useUser();
  const { authenticated, ready } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();

  const {
    data: listing,
    isLoading: isListingLoading,
    error: listingError,
    refetch: refetchListing,
  } = useQuery({
    ...sponsorDashboardListingQuery(slug || ''),
    // Always refresh the edit form from the server so deadline edits do not
    // reopen from stale React Query cache.
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  const { isSwitching: isSwitchingSponsor } = useAutoSwitchSponsor({
    error: listingError,
    refetch: refetchListing,
    queryKey: ['sponsor-dashboard-listing', slug || ''],
  });

  useEffect(() => {
    // Handle 403 errors for non-GOD users (must run before error page check)
    if (listingError && !isSwitchingSponsor && user?.role !== 'GOD') {
      const error = listingError as any;
      if (error?.response?.status === 403) {
        toast.error('This listing does not belong to you');
        router.push('/earn/dashboard/listings');
        return;
      }
    }
  }, [listingError, router, user?.role, isSwitchingSponsor]);

  useEffect(() => {
    if (isListingLoading || isUserLoading || !ready) return;
    if (listing) {
      // Only redirect non-GOD users on sponsor mismatch
      if (
        listing.sponsorId !== user?.currentSponsorId &&
        user?.role !== 'GOD'
      ) {
        router.push('/earn/dashboard/listings');
        return;
      }
    }
  }, [
    listing,
    user?.currentSponsorId,
    user?.role,
    router,
    isListingLoading,
    isUserLoading,
    ready,
  ]);

  useEffect(() => {
    const handleRouteComplete = () => {
      queryClient.invalidateQueries({
        queryKey: ['sponsor-dashboard-listing', slug],
      });
    };

    router.events.on('routeChangeComplete', handleRouteComplete);

    return () => {
      router.events.off('routeChangeComplete', handleRouteComplete);
    };
  }, [router.events, queryClient, slug]);

  useEffect(() => {
    localStorage.removeItem(AUTO_GENERATE_STORAGE_KEY);
  }, []);

  if (ready && !authenticated) {
    return <Login isOpen={true} onClose={() => {}} />;
  }

  const showContent = user?.currentSponsor?.id || user?.role === 'GOD';

  const is403Error =
    listingError &&
    (listingError as any)?.response?.status === 403 &&
    user?.role !== 'GOD';
  if (
    !user ||
    !authenticated ||
    !showContent ||
    !ready ||
    isListingLoading ||
    isSwitchingSponsor ||
    is403Error
  ) {
    return <ListingBuilderSkeleton />;
  }

  if (route !== 'new' && (!slug || !listing)) {
    return (
      <Default
        meta={
          <Meta
            title="Future of Work | Sierra Leone's Digital Marketplace for Work"
            description="Find paid work, bounties, quests, and projects on Future of Work — Sierra Leone's digital marketplace connecting talent with real opportunities. Built by Christex Foundation."
            noIndex
          />
        }
      >
        <Header />
        <ErrorSection message="Sorry! The bounty you are looking for is not available." />
      </Default>
    );
  }

  return (
    <ListingBuilderProvider
      listing={
        route === 'duplicate'
          ? {
              ...listing,
              title: listing?.title + ' (copy)',
              slug: '',
              isPublished: false,
              publishedAt: undefined,
              id: undefined,
              deadline: undefined,
              status: 'OPEN',
            }
          : listing
      }
      isEditing={!!listing?.publishedAt}
    />
  );
}
