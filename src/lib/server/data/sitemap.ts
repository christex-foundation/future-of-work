// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { prisma } from '@/prisma';

export type SitemapListingRow = {
  readonly slug: string;
  readonly deadline: Date | null;
  readonly updatedAt: Date;
};

const PUBLISHED_OPEN_LISTING_WHERE = {
  status: 'OPEN',
  isPublished: true,
  isActive: true,
  isPrivate: false,
} as const;

/**
 * Published open listings for `/sitemap.xml`, newest first.
 */
export async function findPublishedOpenListingsForSitemap(
  take: number,
): Promise<readonly SitemapListingRow[]> {
  if (take <= 0) {
    return [];
  }
  return prisma.bounties.findMany({
    where: PUBLISHED_OPEN_LISTING_WHERE,
    select: {
      slug: true,
      deadline: true,
      updatedAt: true,
    },
    take,
    orderBy: {
      updatedAt: 'desc',
    },
  });
}
