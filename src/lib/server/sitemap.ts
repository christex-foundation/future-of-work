// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { getSiteUrl } from '@/lib/env';
import { findPublishedOpenListingsForSitemap } from '@/lib/server/data/sitemap';
import logger from '@/lib/server/log';

const MAX_URLS = 50000;

export type SitemapChangeFrequency =
  | 'always'
  | 'hourly'
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'yearly'
  | 'never';

export type SitemapEntry = {
  readonly url: string;
  readonly lastModified: Date;
  readonly changeFrequency: SitemapChangeFrequency;
  readonly priority: number;
};

function getStaticRoutes(baseUrl: string, now: Date): readonly SitemapEntry[] {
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

const escapeXml = (value: string): string =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');

/**
 * Sitemap entries for `/sitemap.xml`. Same loc set as the former App
 * Router `sitemap.ts`.
 */
export async function buildSitemapEntries(): Promise<readonly SitemapEntry[]> {
  const now = new Date();
  const baseUrl = getSiteUrl();
  const entries: SitemapEntry[] = [...getStaticRoutes(baseUrl, now)];

  try {
    const remaining = Math.max(0, MAX_URLS - entries.length);
    const listings = await findPublishedOpenListingsForSitemap(remaining);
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
    logger.error('Error generating sitemap listings:', error);
  }

  return entries.slice(0, MAX_URLS);
}

const priorityXml = (priority: number): string =>
  Number.isInteger(priority) ? priority.toFixed(1) : String(priority);

export function sitemapXml(entries: readonly SitemapEntry[]): string {
  const urls = entries
    .map(
      (entry) => `  <url>
    <loc>${escapeXml(entry.url)}</loc>
    <lastmod>${entry.lastModified.toISOString()}</lastmod>
    <changefreq>${entry.changeFrequency}</changefreq>
    <priority>${priorityXml(entry.priority)}</priority>
  </url>`,
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
}
