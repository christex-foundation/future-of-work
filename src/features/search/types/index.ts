import type { Listing } from '@/features/listings/types';

export type ListingSearch = Listing & { readonly searchType: 'listing' };

export type SearchResult = ListingSearch;
