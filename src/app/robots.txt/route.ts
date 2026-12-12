import { NextResponse } from 'next/server';

import { getSiteUrl, isProduction } from '@/lib/env';
import { PUBLIC_ROUTES } from '@/lib/server/public-routes';

const ROBOTS_PATH = '/robots.txt';
if (!PUBLIC_ROUTES.has(ROBOTS_PATH)) {
  throw new Error(`${ROBOTS_PATH} must stay on the public-route list`);
}

export async function GET(): Promise<NextResponse> {
  const production = isProduction();
  const baseUrl = getSiteUrl();
  const sitemapLine = `Sitemap: ${baseUrl}/sitemap.xml`;

  // Non-production deployments stay out of search indexes.
  if (!production) {
    const robotsTxt = `User-agent: *
Disallow: /
${sitemapLine}`;

    return new NextResponse(robotsTxt, {
      headers: {
        'Content-Type': 'text/plain',
      },
    });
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
${sitemapLine}`.trim();

  return new NextResponse(robotsTxt, {
    headers: {
      'Content-Type': 'text/plain',
    },
  });
}
