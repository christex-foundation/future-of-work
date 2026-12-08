// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Slugs and titles written by prisma/seed.ts (docs/dev-staging-data.md).
// Synthetic only. Change them here when the seed changes.

export const SEED = {
  sponsorAlpha: { slug: 'qa-sponsor-alpha', name: 'QA Sponsor Alpha' },
  sponsorBeta: { slug: 'qa-sponsor-beta', name: 'QA Sponsor Beta' },
  talentUsernames: ['qa-talent-1', 'qa-talent-2', 'qa-talent-3'],
  openBounty: { slug: 'qa-open-bounty', title: 'QA open bounty' },
  openProject: { slug: 'qa-open-project', title: 'QA open project' },
  winnersBounty: {
    slug: 'qa-winners-bounty',
    title: 'QA bounty with winners announced',
  },
  draftBounty: { slug: 'qa-draft-bounty', title: 'QA draft bounty' },
  betaBounty: { slug: 'qa-open-bounty-beta', title: 'QA open bounty beta' },
  betaProject: { slug: 'qa-open-project-beta', title: 'QA open project beta' },
  bountyTemplate: { slug: 'qa-template-bounty', title: 'QA bounty template' },
  projectTemplate: {
    slug: 'qa-template-project',
    title: 'QA project template',
  },
  tokenSymbol: 'USDC',
} as const;

/** URLs the cleanup removed. Each must 404 or redirect to a kept page. */
export const REMOVED_URLS: readonly string[] = [
  '/earn/grants',
  '/earn/hackathon/all',
  '/earn/feed',
  '/earn/talent-olympics',
  '/earn/renaissance',
  '/collaborate',
  '/projects',
  '/fast-track',
  '/member-perks',
  '/branding',
  '/api/hello',
  '/api/email/validate',
  '/api/submission/like',
  '/api/auth/signin',
];

/** Unique, synthetic text for rows a run creates. */
export function runTag(): string {
  return `qa-e2e-${Date.now().toString(36)}`;
}
