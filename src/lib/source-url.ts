// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

export const SOURCE_REPO_URL =
  'https://github.com/christex-foundation/future-of-work';

/**
 * AGPL section 13 source offer. `GIT_SHA` is inlined at build from
 * `VERCEL_GIT_COMMIT_SHA` or `GIT_SHA` in `next.config.ts`, truncated
 * to 12 characters so exception caps do not move with SHA length.
 */
export function sourceHref(): string {
  const sha = (process.env.GIT_SHA ?? '').trim();
  if (sha.length === 0 || sha === 'unknown') {
    return SOURCE_REPO_URL;
  }
  return `${SOURCE_REPO_URL}/tree/${encodeURIComponent(sha)}`;
}
