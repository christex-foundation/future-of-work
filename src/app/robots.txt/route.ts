import { NextResponse } from 'next/server';

import { getSiteUrl, isProduction } from '@/lib/env';
import { PUBLIC_ROUTES } from '@/lib/server/public-routes';

import { generateSitemaps } from '../sitemap';

const ROBOTS_PATH = '/robots.txt';
if (!PUBLIC_ROUTES.has(ROBOTS_PATH)) {
  throw new Error(`${ROBOTS_PATH} must stay on the public-route list`);
}

export async function GET(): Promise<NextResponse> {
  const production = isProduction();
  const baseUrl = getSiteUrl();

  // Non-production deployments stay out of search indexes.
  if (!production) {
    const robotsTxt = `User-agent: *
Disallow: /`;

    return new NextResponse(robotsTxt, {
      headers: {
        'Content-Type': 'text/plain',
      },
    });
  }

  let sitemapLines = '';
  try {
    const sitemaps = await generateSitemaps();
    sitemapLines = sitemaps
      .map((sitemap) => `Sitemap: ${baseUrl}/sitemap/${sitemap.id}.xml`)
      .join('\n');
  } catch (error) {
    console.error('Error generating robots sitemap entries:', error);
  }

  const robotsTxt = `User-agent: *
Allow: /
Disallow: /earn/dashboard/
Disallow: /auth/
Disallow: /earn/signin
Disallow: /earn/signup
# AI Agents: See skill.md for API documentation
# Skill: ${baseUrl}/skill.md
# Heartbeat: ${baseUrl}/heartbeat.md
${sitemapLines}`.trim();

  return new NextResponse(robotsTxt, {
    headers: {
      'Content-Type': 'text/plain',
    },
  });
}
