import { prisma } from '@/prisma';

type ListingWithCount<T> = T & {
  readonly _count: {
    readonly Comments: number;
    readonly Submission: number;
  };
};

/**
 * Comment.refId is not a database foreign key, so Prisma cannot `_count.Comments`
 * from Bounties. Attach the same top-level comment count the listing cards used.
 */
export async function attachCommentCounts<
  T extends {
    readonly id: string;
    readonly _count?: {
      readonly Submission?: number;
      readonly Comments?: number;
    };
  },
>(listings: T[]): Promise<Array<ListingWithCount<T>>> {
  if (listings.length === 0) {
    return [];
  }
  const grouped = await prisma.comment.groupBy({
    by: ['refId'],
    where: {
      refId: { in: listings.map((listing) => listing.id) },
      isActive: true,
      isArchived: false,
      replyToId: null,
      type: { not: 'SUBMISSION' },
    },
    _count: { _all: true },
  });
  const counts = new Map(grouped.map((row) => [row.refId, row._count._all]));
  return listings.map((listing) => ({
    ...listing,
    _count: {
      Submission: listing._count?.Submission ?? 0,
      Comments: counts.get(listing.id) ?? 0,
    },
  }));
}
