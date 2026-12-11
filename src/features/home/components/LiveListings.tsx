import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useMemo } from 'react';

import { dayjs } from '@/utils/dayjs';

import { ListingCardMini } from '@/features/listings/components/ListingCardMini';
import { liveListingsQuery } from '@/features/listings/queries/live-listings';

interface LiveListingProps {
  children: ReactNode;
  excludeIds?: string[] | undefined;
  exclusiveSponsorId?: string | undefined;
}

export const LiveListings = ({
  children,
  exclusiveSponsorId,
  excludeIds: ids,
}: LiveListingProps) => {
  const deadline = useMemo(() => dayjs().add(1, 'day').toISOString(), []);

  const { data: listings } = useQuery(
    liveListingsQuery({
      take: 5,
      deadline,
      order: 'asc',
      excludeIds: ids ? ids : undefined,
      exclusiveSponsorId,
    }),
  );
  return (
    <div>
      {children}
      <div className="mt-1 flex w-full flex-col">
        {listings?.map((listing) => {
          return <ListingCardMini bounty={listing} key={listing?.id} />;
        })}
      </div>
    </div>
  );
};
