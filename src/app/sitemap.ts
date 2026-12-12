import type { MetadataRoute } from 'next';

import { getSiteUrl } from '@/lib/env';
import { prisma } from '@/prisma';

const MAX_URLS = 50000;

export const revalidate = 86400; // 1 day

const PUBLISHED_OPEN_LISTING_WHERE = {
  status: 'OPEN',
  isPublished: true,
  isActive: true,
  isPrivate: false,
} as const;

function getStaticRoutes(baseUrl: string, now: Date): MetadataRoute.Sitemap {
  return [
    {
      url: `${baseUrl}/`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 1.0,
    },
    {
      url: `${baseUrl}/earn/jobs/`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.95,
    },
    {
      url: `${baseUrl}/earn/bounties/`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.95,
    },
    {
      url: `${baseUrl}/earn/all/`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/earn/projects/`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.95,
    },
    {
      url: `${baseUrl}/earn/sponsor/`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/earn/new/`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/earn/agents/`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/earn/agents/listings/`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.7,
    },
  ];
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const baseUrl = getSiteUrl();
  const entries: MetadataRoute.Sitemap = [...getStaticRoutes(baseUrl, now)];

  try {
    const remaining = Math.max(0, MAX_URLS - entries.length);
    const listings = await prisma.bounties.findMany({
      where: PUBLISHED_OPEN_LISTING_WHERE,
      select: {
        slug: true,
        deadline: true,
        updatedAt: true,
      },
      take: remaining,
      orderBy: {
        updatedAt: 'desc',
      },
    });

    for (const listing of listings) {
      entries.push({
        url: `${baseUrl}/earn/listing/${listing.slug}/`,
        lastModified: listing.updatedAt,
        changeFrequency:
          listing.deadline && listing.deadline > now ? 'weekly' : 'monthly',
        priority: 0.9,
      });
    }
  } catch (error) {
    console.error('Error generating sitemap listings:', error);
  }

  return entries.slice(0, MAX_URLS);
}
