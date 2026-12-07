// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

export const PUBLIC_ROUTES: ReadonlySet<string> = new Set([
  '/api/listings/count',
  '/api/pro/perks',
  '/api/report-listing',
]);

export function isPublicRoute(path: string): boolean {
  return PUBLIC_ROUTES.has(path);
}
