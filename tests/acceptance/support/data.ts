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
  // #349 Alpha fixtures. Re-seed resets announce state on winnersPending.
  winnersPending: {
    id: seedId(0x46),
    slug: 'qa-winners-pending',
    title: 'QA closed bounty awaiting winners',
  },
  shareCardLongTitle: {
    id: seedId(0x47),
    slug: 'qa-share-card-long-title',
    title: shareCardLongTitle(),
  },
  shareCardNonLatin: {
    id: seedId(0x48),
    slug: 'qa-share-card-non-latin',
    title: 'مهمة مدفوعة: Mek wi tek di wok kam',
  },
  // #363 Alpha project. Seed resets payment state on this winner and on …070.
  paidProject: {
    id: seedId(0x49),
    slug: 'qa-paid-project',
    title: 'QA paid project, winner paid in tranches',
  },
  winnerSubmissionId: seedId(0x70),
  rejectedSubmissionId: seedId(0x71),
  pendingTalent1SubmissionId: seedId(0x72),
  pendingTalent2SubmissionId: seedId(0x73),
  paidProjectWinnerId: seedId(0x74),
  /**
   * Public finalized devnet transfers (docs/dev-staging-data.md).
   * TX1/TX2 pay …074 only. TX3 pays …070. A txId can be recorded once.
   */
  devnetPayments: {
    mint: 'DWHUDSnSc2UfVvDTHjA8navcFSaXFyiJNuwibrvB1GT4',
    winnerWallet: '3EeR2qZjsvSAsrEDoqn8JDaXMyt6jESmkj514YAuu4rt',
    txTranche1:
      'sNdxLrGeMa35i3gmf137cE836EjSStg8aDw8rk2vzaGNetaWPfK1ipCQ7bar7gq5zjmngiV7oXdB8HdCHnJAc1B',
    txTranche2:
      '5bXH344zkCfrRRwQWdjhpdAHTEY3MsdFcE7CG329q69CafDGyx1kse2zgp1hJJpj6Ant9M9b46KVVqeVcXApkJdy',
    txBounty:
      '35qbUpRnUR4Bn9RURsQZRKT7F44ZBiFbamB1EfQmb1UFApCifQgRdZiSkRTFbru9pzQcZSmt4LFUnnWqhrWocqRW',
  },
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

/**
 * Same 300-character title as `QA_SHARE_CARD_LONG_TITLE` in prisma/seed.ts.
 */
function shareCardLongTitle(): string {
  const head = 'QA share-card title of exactly three hundred characters. ';
  return `${head}${'x'.repeat(300 - head.length)}`;
}
