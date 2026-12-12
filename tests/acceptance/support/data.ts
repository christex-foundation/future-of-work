// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Slugs and titles written by prisma/seed.ts (docs/dev-staging-data.md).
// Synthetic only. Change them here when the seed changes.

// IDs match prisma/seed.ts `seedId` (00000000-0000-4000-a000- + 12 hex digits).
const seedId = (n: number): string =>
  `00000000-0000-4000-a000-${n.toString(16).padStart(12, '0')}`;

export const SEED = {
  sponsorAlpha: { slug: 'qa-sponsor-alpha', name: 'QA Sponsor Alpha' },
  sponsorBeta: { slug: 'qa-sponsor-beta', name: 'QA Sponsor Beta' },
  talentUsernames: ['qa-talent-1', 'qa-talent-2', 'qa-talent-3'],
  // The business Privy login is a member of both Alpha and Beta (J3 switch).
  // Not qa-sponsor-alpha: that slug is the admin's currentSponsor on GET /api/user.
  businessUsername: 'qa-sponsor-beta',
  openBounty: {
    id: seedId(0x40),
    slug: 'qa-open-bounty',
    title: 'QA open bounty',
  },
  openProject: {
    id: seedId(0x41),
    slug: 'qa-open-project',
    title: 'QA open project',
  },
  winnersBounty: {
    id: seedId(0x42),
    slug: 'qa-winners-bounty',
    title: 'QA bounty with winners announced',
  },
  draftBounty: {
    id: seedId(0x43),
    slug: 'qa-draft-bounty',
    title: 'QA draft bounty',
  },
  betaBounty: {
    id: seedId(0x44),
    slug: 'qa-open-bounty-beta',
    title: 'QA open bounty beta',
  },
  betaProject: {
    id: seedId(0x45),
    slug: 'qa-open-project-beta',
    title: 'QA open project beta',
  },
  winnerSubmissionId: seedId(0x70),
  rejectedSubmissionId: seedId(0x71),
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
  '/earn/hackathon',
  '/earn/hackathon/all',
  '/earn/feed',
  '/earn/regions',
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
  '/api/chapters',
  '/api/feed',
  '/api/auth/signin',
];

/** Unique, synthetic text for rows a run creates. */
export function runTag(): string {
  return `qa-e2e-${Date.now().toString(36)}`;
}
