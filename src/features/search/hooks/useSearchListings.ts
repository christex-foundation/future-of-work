import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';

import { api } from '@/lib/api';

import type { SearchSkills, SearchStatus } from '../constants/schema';
import type { SearchResult } from '../types';

interface SearchListingsParams {
  query: string;
  status?: SearchStatus[] | undefined;
  skills?: SearchSkills[] | undefined;
  bountiesLimit?: number | undefined;
  userRegion?: string[] | undefined;
  initialData?: SearchListingsResponse | null | undefined;
}

interface SearchListingsResponse {
  results: SearchResult[];
  count: string;
  bountiesCount: number;
}

export const fetchSearchListings = async ({
  query,
  status = [],
  skills = [],
  bountiesLimit = 10,
  bountiesOffset = 0,
  userRegion,
}: SearchListingsParams & {
  bountiesOffset?: number | undefined;
}): Promise<SearchListingsResponse> => {
  const queryParams = new URLSearchParams({
    bountiesLimit: bountiesLimit.toString(),
  });

  if (status.length > 0) {
    queryParams.set('status', status.join(','));
  }

  if (skills.length > 0) {
    queryParams.set('skills', skills.join(','));
  }

  if (bountiesOffset > 0) {
    queryParams.set('bountiesOffset', bountiesOffset.toString());
  }

  if (userRegion && userRegion.length > 0) {
    queryParams.set('userRegion', userRegion.join(','));
  }

  const { data } = await api.get(
    `/api/search/${encodeURIComponent(query)}?${queryParams.toString()}`,
  );

  return data;
};

export function useSearchListings({
  query,
  status,
  skills,
  bountiesLimit = 10,
  userRegion,
  initialData,
}: SearchListingsParams) {
  return useInfiniteQuery({
    queryKey: [
      'search-listings',
      query,
      status,
      skills,
      bountiesLimit,
      userRegion,
    ],
    queryFn: ({ pageParam = { bountiesOffset: 0 } }) =>
      fetchSearchListings({
        query,
        status,
        skills,
        bountiesLimit,
        userRegion,
        bountiesOffset: pageParam.bountiesOffset,
      }),
    getNextPageParam: (lastPage, allPages) => {
      const totalLoadedResults = allPages.reduce(
        (sum, page) => sum + page.results.length,
        0,
      );

      const totalAvailableResults = parseInt(lastPage.count, 10) || 0;

      if (totalLoadedResults >= totalAvailableResults) {
        return undefined;
      }

      const currentBountiesOffset = allPages.reduce(
        (sum, page) => sum + page.bountiesCount,
        0,
      );

      return {
        bountiesOffset: currentBountiesOffset,
      };
    },
    enabled: Boolean(query?.trim()),
    initialPageParam: { bountiesOffset: 0 },
    placeholderData: keepPreviousData,
    ...(initialData && {
      initialData: {
        pages: [initialData],
        pageParams: [{ bountiesOffset: 0 }],
      },
    }),
  });
}
