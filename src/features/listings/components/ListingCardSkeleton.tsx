// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { Skeleton } from '@/components/ui/skeleton';

export const ListingCardSkeleton = () => {
  return (
    <div className="rounded-md px-1 py-4 sm:px-4">
      <div className="flex w-full items-center justify-between">
        <div className="flex h-14 w-full sm:h-16">
          <Skeleton className="mr-3 h-14 w-[4.2rem] rounded-md sm:mr-5 sm:h-16 sm:w-[4.6rem]" />
          <div className="flex w-full flex-col justify-between">
            <Skeleton className="h-3.5 w-[60%]" />
            <Skeleton className="h-3 w-[130px]" />
            <div className="flex gap-2">
              <Skeleton className="h-3 w-[56px]" />
              <Skeleton className="h-3 w-[48px]" />
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-4 w-4 rounded-full" />
          <Skeleton className="h-[14px] w-[54px]" />
        </div>
      </div>
    </div>
  );
};
