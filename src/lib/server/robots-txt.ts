// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { getSiteUrl, isProduction } from '@/lib/env';
import { PUBLIC_ROUTES } from '@/lib/server/public-routes';

export const ROBOTS_PATH = '/robots.txt';
if (!PUBLIC_ROUTES.has(ROBOTS_PATH)) {
  throw new Error(`${ROBOTS_PATH} must stay on the public-route list`);
}

/**
 * Body of `/robots.txt`. Non-production stays out of search indexes.
 */
export function robotsTxtBody(): string {
  const baseUrl = getSiteUrl();
  const sitemapLine = `Sitemap: ${baseUrl}/sitemap.xml`;

  if (!isProduction()) {
    return `User-agent: *
Disallow: /
${sitemapLine}`;
  }

  return `User-agent: *
Allow: /
Disallow: /earn/dashboard/
Disallow: /auth/
Disallow: /earn/signin
Disallow: /earn/signup
# AI Agents: See skill.md for API documentation
# Skill: ${baseUrl}/skill.md
# Heartbeat: ${baseUrl}/heartbeat.md
${sitemapLine}`.trim();
}

export async function GET(): Promise<Response> {
  return new Response(robotsTxtBody(), {
    headers: {
      'Content-Type': 'text/plain',
    },
  });
}
