// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

export const PUBLIC_ROUTES: ReadonlySet<string> = new Set([
  '/.well-known/agent.json',
  '/api/agents',
  '/api/client-error',
  '/api/dynamic-og/category',
  '/api/dynamic-og/listing',
  '/api/dynamic-og/pro-talent',
  '/api/dynamic-og/pro-x',
  '/api/dynamic-og/skill',
  '/api/dynamic-og/sponsor',
  '/api/dynamic-og/talent',
  '/api/dynamic-og/winners',
  '/api/email/captured',
  '/api/homepage/recent-earners',
  '/api/homepage/sponsor-count',
  '/api/homepage/stats',
  '/api/homepage/user-count',
  '/api/listings',
  '/api/listings/bookmark/status',
  '/api/listings/count',
  '/api/og/get',
  '/api/pro/perks',
  '/api/report-listing',
  '/api/server-time',
  '/api/wallet/price',
  '/healthz',
  '/robots.txt',
]);

export function isPublicRoute(path: string): boolean {
  return PUBLIC_ROUTES.has(path);
}
