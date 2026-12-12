import { describe, expect, it } from 'vitest';

import { skillsArraySchema } from '@/interface/skills';
import { listingIdsWithParentSkills } from '@/lib/server/data/json-filters';
import { prisma } from '@/prisma';

import { eligibilityQuestionSchema } from '@/features/listing-builder/types/schema';
import { getListingStatus } from '@/features/listings/utils/status';
import { emailRegex } from '@/features/social/utils/regex';

import {
  AUTH_SUBJECT_FIELD,
  QA_SHARE_CARD_LONG_TITLE,
  QA_SHARE_CARD_NON_LATIN_TITLE,
  TALENT_REFERRAL_CODE,
  assertSeedAllowed,
  runSeed,
} from '../../prisma/seed';
import { QA_PUBLISHED_LISTING_SLUG } from '../../scripts/qa-published-listing.mjs';

describe('synthetic QA seed', () => {
  it('[AC:A9] refuses to run unless SEED_ALLOW is staging', async () => {
    const previous = process.env.SEED_ALLOW;
    delete process.env.SEED_ALLOW;
    try {
      expect(() => assertSeedAllowed()).toThrow(/SEED_ALLOW=staging/);
      await expect(runSeed(prisma)).rejects.toThrow(/SEED_ALLOW=staging/);
      expect(await prisma.user.count()).toBe(0);
    } finally {
      if (previous === undefined) {
        delete process.env.SEED_ALLOW;
      } else {
        process.env.SEED_ALLOW = previous;
      }
    }
  });

  it('[AC:A9] refuses to run in a production environment', () => {
    process.env.SEED_ALLOW = 'staging';
    const previousApp = process.env.APP_ENV;
    const previousVercel = process.env.VERCEL_ENV;
    process.env.APP_ENV = 'production';
    try {
      expect(() => assertSeedAllowed()).toThrow(/production environment/);
    } finally {
      if (previousApp === undefined) {
        delete process.env.APP_ENV;
      } else {
        process.env.APP_ENV = previousApp;
      }
    }
    process.env.APP_ENV = 'production ';
    try {
      expect(() => assertSeedAllowed()).toThrow(/production environment/);
    } finally {
      if (previousApp === undefined) {
        delete process.env.APP_ENV;
      } else {
        process.env.APP_ENV = previousApp;
      }
    }
    process.env.VERCEL_ENV = 'production';
    try {
      expect(() => assertSeedAllowed()).toThrow(/production environment/);
    } finally {
      if (previousVercel === undefined) {
        delete process.env.VERCEL_ENV;
      } else {
        process.env.VERCEL_ENV = previousVercel;
      }
    }
    process.env.APP_ENV = 'PRODUCTION';
    try {
      expect(() => assertSeedAllowed()).toThrow(/production environment/);
    } finally {
      if (previousApp === undefined) {
        delete process.env.APP_ENV;
      } else {
        process.env.APP_ENV = previousApp;
      }
    }
  });

  it('[AC:A9] upserts the same row counts on a second run with no duplicates', async () => {
    process.env.SEED_ALLOW = 'staging';
    delete process.env.SEED_TALENT_SUBJECT;
    delete process.env.SEED_SPONSOR_SUBJECT;
    delete process.env.SEED_ADMIN_SUBJECT;
    delete process.env.PRIVY_TEST_TALENT_EMAIL;
    delete process.env.PRIVY_TEST_BUSINESS_EMAIL;
    delete process.env.PRIVY_TEST_ADMIN_EMAIL;

    const first = await runSeed(prisma);
    expect(first).toEqual({
      users: 7,
      sponsors: 3,
      listings: 10,
      templates: 2,
      tokens: 1,
      comments: 3,
      submissions: 5,
      memberships: 5,
      credits: 3,
    });

    const talent = await prisma.user.findUniqueOrThrow({
      where: { email: 'qa-talent-1@example.com' },
    });
    expect(talent[AUTH_SUBJECT_FIELD]).toBe('seed:qa-talent-1');
    expect(skillsArraySchema.safeParse(talent.skills).success).toBe(true);

    const listing = await prisma.bounties.findFirstOrThrow({
      where: { slug: QA_PUBLISHED_LISTING_SLUG },
    });
    expect(skillsArraySchema.safeParse(listing.skills).success).toBe(true);
    const frontendIds = await listingIdsWithParentSkills(['Frontend']);
    expect(frontendIds).toHaveLength(10);

    const admin = await prisma.user.findUniqueOrThrow({
      where: { email: 'qa-admin@example.com' },
    });
    expect(admin.role).toBe('GOD');
    expect(admin.isTalentFilled).toBe(true);
    expect(admin.currentSponsorId).toBeTruthy();
    expect(
      await prisma.userSponsors.count({ where: { userId: admin.id } }),
    ).toBe(1);

    expect(listing.agentAccess).toBe('AGENT_ALLOWED');
    expect(listing.pocSocials).toMatch(emailRegex);
    const winners = await prisma.bounties.findFirstOrThrow({
      where: { slug: 'qa-winners-bounty' },
    });
    expect(winners.status).toBe('OPEN');
    expect(winners.isWinnersAnnounced).toBe(true);
    expect(getListingStatus({ ...winners, totalPaymentsMade: 0 })).toBe(
      'Payment Pending',
    );
    const pendingWinners = await prisma.bounties.findFirstOrThrow({
      where: { slug: 'qa-winners-pending' },
    });
    expect(pendingWinners.id).toBe('00000000-0000-4000-a000-000000000046');
    expect(pendingWinners.sponsorId).toBe(winners.sponsorId);
    expect(pendingWinners.isPublished).toBe(true);
    expect(pendingWinners.isWinnersAnnounced).toBe(false);
    expect(pendingWinners.winnersAnnouncedAt).toBeNull();
    const pendingDeadline = pendingWinners.deadline;
    expect(pendingDeadline).toBeInstanceOf(Date);
    expect(pendingDeadline?.getTime()).toBeLessThan(Date.now());
    expect(getListingStatus({ ...pendingWinners, totalPaymentsMade: 0 })).toBe(
      'In Review',
    );
    const pendingSubs = await prisma.submission.findMany({
      where: { listingId: pendingWinners.id },
      orderBy: { id: 'asc' },
    });
    expect(pendingSubs).toHaveLength(2);
    expect(pendingSubs.map((row) => row.id)).toEqual([
      '00000000-0000-4000-a000-000000000072',
      '00000000-0000-4000-a000-000000000073',
    ]);
    expect(pendingSubs.every((row) => row.isWinner === false)).toBe(true);
    expect(pendingSubs.every((row) => row.winnerPosition === null)).toBe(true);
    expect(pendingSubs.every((row) => row.status === 'Pending')).toBe(true);
    const longTitle = await prisma.bounties.findFirstOrThrow({
      where: { slug: 'qa-share-card-long-title' },
    });
    expect(longTitle.id).toBe('00000000-0000-4000-a000-000000000047');
    expect(longTitle.isPublished).toBe(true);
    expect(longTitle.title).toBe(QA_SHARE_CARD_LONG_TITLE);
    expect(longTitle.title).toHaveLength(300);
    const nonLatin = await prisma.bounties.findFirstOrThrow({
      where: { slug: 'qa-share-card-non-latin' },
    });
    expect(nonLatin.id).toBe('00000000-0000-4000-a000-000000000048');
    expect(nonLatin.isPublished).toBe(true);
    expect(nonLatin.title).toBe(QA_SHARE_CARD_NON_LATIN_TITLE);
    expect(nonLatin.title).toMatch(/[\u0600-\u06FF]/);
    expect(talent.walletAddress).toBe(
      '3EeR2qZjsvSAsrEDoqn8JDaXMyt6jESmkj514YAuu4rt',
    );
    const usdc = await prisma.tokenMetadata.findUniqueOrThrow({
      where: { tokenSymbol: 'USDC' },
    });
    expect(usdc.mintAddress).toBe(
      'DWHUDSnSc2UfVvDTHjA8navcFSaXFyiJNuwibrvB1GT4',
    );
    expect(usdc.decimals).toBe(6);
    const paidProject = await prisma.bounties.findFirstOrThrow({
      where: { slug: 'qa-paid-project' },
    });
    expect(paidProject.id).toBe('00000000-0000-4000-a000-000000000049');
    expect(paidProject.sponsorId).toBe(winners.sponsorId);
    expect(paidProject.type).toBe('project');
    expect(paidProject.isPublished).toBe(true);
    expect(paidProject.isWinnersAnnounced).toBe(true);
    expect(paidProject.rewardAmount).toBe(800);
    expect(getListingStatus({ ...paidProject, totalPaymentsMade: 0 })).toBe(
      'Payment Pending',
    );
    const paidSub = await prisma.submission.findUniqueOrThrow({
      where: { id: '00000000-0000-4000-a000-000000000074' },
    });
    expect(paidSub.listingId).toBe(paidProject.id);
    expect(paidSub.userId).toBe(talent.id);
    expect(paidSub.isWinner).toBe(true);
    expect(paidSub.winnerPosition).toBe(1);
    expect(paidSub.rewardInUSD).toBe(800);
    expect(paidSub.isPaid).toBe(false);
    expect(paidSub.paymentDetails).toBeNull();
    expect(paidSub.paymentSynced).toBe(false);
    const winnerSub = await prisma.submission.findUniqueOrThrow({
      where: { id: '00000000-0000-4000-a000-000000000070' },
    });
    expect(winnerSub.listingId).toBe(winners.id);
    expect(winnerSub.isPaid).toBe(false);
    expect(winnerSub.paymentDetails).toBeNull();
    expect(winnerSub.paymentSynced).toBe(false);
    const project = await prisma.bounties.findFirstOrThrow({
      where: { slug: 'qa-open-project' },
    });
    expect(
      eligibilityQuestionSchema.array().safeParse(project.eligibility).success,
    ).toBe(true);
    const member = await prisma.user.findUniqueOrThrow({
      where: { email: 'qa-sponsor-alpha@example.com' },
    });
    expect(member.telegram).toBeTruthy();
    expect(
      await prisma.userSponsors.count({ where: { userId: member.id } }),
    ).toBe(2);
    const sponsor = await prisma.sponsors.findUniqueOrThrow({
      where: { slug: 'qa-sponsor-alpha' },
    });
    expect(sponsor.entityName).toBeTruthy();
    const pending = await prisma.sponsors.findUniqueOrThrow({
      where: { slug: 'qa-sponsor-pending' },
    });
    expect(pending.isVerified).toBe(false);

    expect(talent.referralCode).toBe(TALENT_REFERRAL_CODE);
    const referred = await prisma.user.findUniqueOrThrow({
      where: { email: 'qa-talent-2@example.com' },
    });
    expect(referred.referredById).toBe(talent.id);
    const spent = await prisma.user.findUniqueOrThrow({
      where: { email: 'qa-talent-3@example.com' },
    });
    const spentCredits = await prisma.creditLedger.findMany({
      where: { userId: spent.id },
    });
    expect(spentCredits).toHaveLength(3);
    expect(spentCredits.every((row) => row.change < 0)).toBe(true);
    expect(spentCredits.reduce((sum, row) => sum + row.change, 0)).toBe(-3);

    const second = await runSeed(prisma);
    expect(second).toEqual(first);

    process.env.SEED_TALENT_SUBJECT = 'did:privy:test-0000';
    const linked = await runSeed(prisma);
    expect(linked).toEqual(first);
    const linkedTalent = await prisma.user.findUniqueOrThrow({
      where: { email: 'qa-talent-1@example.com' },
    });
    expect(linkedTalent[AUTH_SUBJECT_FIELD]).toBe('did:privy:test-0000');
    expect(await prisma.user.count()).toBe(7);

    process.env.PRIVY_TEST_TALENT_EMAIL = 'QA-Talent-1-Privy@Example.COM';
    process.env.PRIVY_TEST_BUSINESS_EMAIL =
      'qa-sponsor-alpha-privy@example.com';
    process.env.PRIVY_TEST_ADMIN_EMAIL = 'qa-admin-privy@example.com';
    const emailed = await runSeed(prisma);
    expect(emailed).toEqual(first);
    const emailedTalent = await prisma.user.findUniqueOrThrow({
      where: { email: 'qa-talent-1-privy@example.com' },
    });
    expect(emailedTalent.id).toBe(linkedTalent.id);
    expect(
      await prisma.user.findUnique({
        where: { email: 'qa-talent-1@example.com' },
      }),
    ).toBeNull();
    expect(
      (
        await prisma.user.findUniqueOrThrow({
          where: { email: 'qa-sponsor-alpha-privy@example.com' },
        })
      ).username,
    ).toBe('qa-sponsor-alpha');
    expect(
      (
        await prisma.user.findUniqueOrThrow({
          where: { email: 'qa-admin-privy@example.com' },
        })
      ).role,
    ).toBe('GOD');
    expect(await prisma.user.count()).toBe(7);
  });
});
