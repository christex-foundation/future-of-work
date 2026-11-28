import type { PrismaClient } from '../../src/generated/prisma/client';
import { getDb } from './db';
import {
  COMPLETED_SLUG,
  COMPLETED_TITLE,
  E2E_SPONSOR_2_NAME,
  E2E_SPONSOR_2_SLUG,
  E2E_SPONSOR_SLUG,
  OTHER_LISTING_SLUG,
  OTHER_LISTING_TITLE,
  reviewSlug,
  reviewTitle,
  submitSlug,
  submitTitle,
  WORKER_SLOTS,
} from './listings';

const PLACEHOLDER_TALENT_EMAIL = 'talent.e2e@example.com';
const PLACEHOLDER_EMPLOYER_EMAIL = 'employer.e2e@example.com';
const PLACEHOLDER_EMPLOYER_2_EMAIL = 'employer2.e2e@example.com';
const PLACEHOLDER_ADMIN_EMAIL = 'admin.e2e@example.com';
const PLACEHOLDER_LEARNER_EMAIL = 'learner.e2e@example.com';
const PLACEHOLDER_TALENT_DID = 'did:privy:e2e-talent';
const PLACEHOLDER_EMPLOYER_DID = 'did:privy:e2e-employer';
const PLACEHOLDER_EMPLOYER_2_DID = 'did:privy:e2e-employer-2';
const PLACEHOLDER_ADMIN_DID = 'did:privy:e2e-admin';
const PLACEHOLDER_LEARNER_DID = 'did:privy:e2e-learner';
const TALENT_USERNAME = 'e2e-talent';
const EMPLOYER_USERNAME = 'e2e-employer';
const EMPLOYER_2_USERNAME = 'e2e-employer-2';
const ADMIN_USERNAME = 'e2e-admin';
const LEARNER_USERNAME = 'e2e-learner';
const E2E_USERNAMES = [
  TALENT_USERNAME,
  EMPLOYER_USERNAME,
  EMPLOYER_2_USERNAME,
  ADMIN_USERNAME,
  LEARNER_USERNAME,
] as const;
const E2E_SPONSOR_SLUGS = [E2E_SPONSOR_SLUG, E2E_SPONSOR_2_SLUG] as const;

interface AccountSeed {
  readonly email: string;
  readonly privyDid: string;
}

function accountFromEnv(
  emailName: string,
  didName: string,
  placeholderEmail: string,
  placeholderDid: string,
): AccountSeed {
  const email =
    process.env[emailName]?.trim().toLowerCase() || placeholderEmail;
  const privyDid = process.env[didName]?.trim() || placeholderDid;
  return { email, privyDid };
}

function daysFromNow(days: number): Date {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

const SKILLS = [{ skills: 'Frontend', subskills: ['React'] }];
const REWARDS = { '1': 100 };

async function resetE2eRows(
  prisma: PrismaClient,
  emails: readonly string[],
  dids: readonly string[],
): Promise<void> {
  await prisma.creditLedger.deleteMany({
    where: {
      user: { username: { in: [...E2E_USERNAMES] } },
    },
  });
  await prisma.submission.deleteMany({
    where: { listing: { slug: { startsWith: 'e2e-' } } },
  });
  await prisma.bounties.deleteMany({
    where: { slug: { startsWith: 'e2e-' } },
  });
  await prisma.userSponsors.deleteMany({
    where: { sponsor: { slug: { in: [...E2E_SPONSOR_SLUGS] } } },
  });
  await prisma.user.deleteMany({
    where: {
      OR: [
        { email: { in: [...emails] } },
        { privyDid: { in: [...dids] } },
        { username: { in: [...E2E_USERNAMES] } },
      ],
    },
  });
  await prisma.sponsors.deleteMany({
    where: { slug: { in: [...E2E_SPONSOR_SLUGS] } },
  });
}

/**
 * Seeds synthetic Earn rows for the scripted journeys. Safe to run again.
 * Emails are example.com and Privy ids are did:privy:e2e-* placeholders unless secrets override them.
 */
export async function seed(): Promise<void> {
  const prisma = getDb();
  const talent = accountFromEnv(
    'PRIVY_TEST_TALENT_EMAIL',
    'PRIVY_TEST_TALENT_DID',
    PLACEHOLDER_TALENT_EMAIL,
    PLACEHOLDER_TALENT_DID,
  );
  const employer = accountFromEnv(
    'PRIVY_TEST_EMPLOYER_EMAIL',
    'PRIVY_TEST_EMPLOYER_DID',
    PLACEHOLDER_EMPLOYER_EMAIL,
    PLACEHOLDER_EMPLOYER_DID,
  );
  const employer2 = accountFromEnv(
    'PRIVY_TEST_EMPLOYER_2_EMAIL',
    'PRIVY_TEST_EMPLOYER_2_DID',
    PLACEHOLDER_EMPLOYER_2_EMAIL,
    PLACEHOLDER_EMPLOYER_2_DID,
  );
  const admin = accountFromEnv(
    'PRIVY_TEST_ADMIN_EMAIL',
    'PRIVY_TEST_ADMIN_DID',
    PLACEHOLDER_ADMIN_EMAIL,
    PLACEHOLDER_ADMIN_DID,
  );
  const learner = accountFromEnv(
    'PRIVY_TEST_LEARNER_EMAIL',
    'PRIVY_TEST_LEARNER_DID',
    PLACEHOLDER_LEARNER_EMAIL,
    PLACEHOLDER_LEARNER_DID,
  );

  await resetE2eRows(
    prisma,
    [
      talent.email,
      employer.email,
      employer2.email,
      admin.email,
      learner.email,
      PLACEHOLDER_TALENT_EMAIL,
      PLACEHOLDER_EMPLOYER_EMAIL,
      PLACEHOLDER_EMPLOYER_2_EMAIL,
      PLACEHOLDER_ADMIN_EMAIL,
      PLACEHOLDER_LEARNER_EMAIL,
    ],
    [
      talent.privyDid,
      employer.privyDid,
      employer2.privyDid,
      admin.privyDid,
      learner.privyDid,
      PLACEHOLDER_TALENT_DID,
      PLACEHOLDER_EMPLOYER_DID,
      PLACEHOLDER_EMPLOYER_2_DID,
      PLACEHOLDER_ADMIN_DID,
      PLACEHOLDER_LEARNER_DID,
    ],
  );

  const sponsor = await prisma.sponsors.create({
    data: {
      name: 'E2E Sponsor',
      slug: E2E_SPONSOR_SLUG,
      industry: 'Education',
      isVerified: true,
      isCaution: false,
    },
  });

  const employerUser = await prisma.user.create({
    data: {
      email: employer.email,
      privyDid: employer.privyDid,
      username: EMPLOYER_USERNAME,
      firstName: 'E2E',
      lastName: 'Employer',
      isTalentFilled: true,
      currentSponsorId: sponsor.id,
      featureModalShown: true,
      acceptedTOS: true,
    },
  });

  await prisma.userSponsors.create({
    data: {
      userId: employerUser.id,
      sponsorId: sponsor.id,
      role: 'ADMIN',
    },
  });

  const talentUser = await prisma.user.create({
    data: {
      email: talent.email,
      privyDid: talent.privyDid,
      username: TALENT_USERNAME,
      firstName: 'E2E',
      lastName: 'Talent',
      isTalentFilled: true,
      location: 'Sierra Leone',
      locationUpdatedAt: new Date('2020-01-01T00:00:00.000Z'),
      featureModalShown: true,
      acceptedTOS: true,
    },
  });

  const sponsor2 = await prisma.sponsors.create({
    data: {
      name: E2E_SPONSOR_2_NAME,
      slug: E2E_SPONSOR_2_SLUG,
      industry: 'Education',
      isVerified: true,
      isCaution: false,
      entityName: 'E2E Sponsor Two Entity',
    },
  });

  const employer2User = await prisma.user.create({
    data: {
      email: employer2.email,
      privyDid: employer2.privyDid,
      username: EMPLOYER_2_USERNAME,
      firstName: 'E2E',
      lastName: 'Employer Two',
      telegram: 'e2e_employer_two',
      isTalentFilled: true,
      currentSponsorId: sponsor2.id,
      featureModalShown: true,
      acceptedTOS: true,
    },
  });

  await prisma.userSponsors.create({
    data: {
      userId: employer2User.id,
      sponsorId: sponsor2.id,
      role: 'ADMIN',
    },
  });

  await prisma.user.create({
    data: {
      email: admin.email,
      privyDid: admin.privyDid,
      username: ADMIN_USERNAME,
      firstName: 'Admin',
      lastName: 'E2E',
      role: 'ADMIN',
      isTalentFilled: true,
      featureModalShown: true,
      acceptedTOS: true,
    },
  });

  await prisma.user.create({
    data: {
      email: learner.email,
      privyDid: learner.privyDid,
      username: LEARNER_USERNAME,
      firstName: 'Learner',
      lastName: 'E2E',
      role: 'LEARNER',
      isTalentFilled: true,
      location: 'Sierra Leone',
      locationUpdatedAt: new Date('2020-01-01T00:00:00.000Z'),
      featureModalShown: true,
      acceptedTOS: true,
    },
  });

  const openDeadline = daysFromNow(14);
  const commitmentDate = daysFromNow(28);

  for (const workerIndex of WORKER_SLOTS) {
    await prisma.bounties.create({
      data: {
        title: submitTitle(workerIndex),
        slug: submitSlug(workerIndex),
        description: 'Seeded open listing for the browse and submit journey.',
        deadline: openDeadline,
        commitmentDate,
        status: 'OPEN',
        isPublished: true,
        publishedAt: new Date(),
        region: 'Global',
        type: 'bounty',
        token: 'USDC',
        rewardAmount: 100,
        rewards: REWARDS,
        skills: SKILLS,
        sponsorId: sponsor.id,
        pocId: employerUser.id,
        pocSocials: employer.email,
        isPrivate: false,
      },
    });

    const review = await prisma.bounties.create({
      data: {
        title: reviewTitle(workerIndex),
        slug: reviewSlug(workerIndex),
        description:
          'Seeded listing with one submission for the review journey.',
        deadline: openDeadline,
        commitmentDate,
        status: 'OPEN',
        isPublished: true,
        publishedAt: new Date(),
        region: 'Global',
        type: 'bounty',
        token: 'USDC',
        rewardAmount: 100,
        rewards: REWARDS,
        skills: SKILLS,
        sponsorId: sponsor.id,
        pocId: employerUser.id,
        pocSocials: employer.email,
        isPrivate: false,
      },
    });

    await prisma.submission.create({
      data: {
        userId: talentUser.id,
        listingId: review.id,
        link: 'https://example.com/e2e-review',
        status: 'Pending',
      },
    });
  }

  await prisma.bounties.create({
    data: {
      title: COMPLETED_TITLE,
      slug: COMPLETED_SLUG,
      description:
        'Seeded completed listing so the open filter has something to hide.',
      deadline: daysFromNow(-7),
      commitmentDate: daysFromNow(-1),
      status: 'CLOSED',
      isPublished: true,
      publishedAt: daysFromNow(-14),
      isWinnersAnnounced: true,
      winnersAnnouncedAt: daysFromNow(-1),
      region: 'Global',
      type: 'bounty',
      token: 'USDC',
      rewardAmount: 100,
      rewards: REWARDS,
      skills: SKILLS,
      sponsorId: sponsor.id,
      pocId: employerUser.id,
      pocSocials: employer.email,
      isPrivate: false,
    },
  });

  const otherListing = await prisma.bounties.create({
    data: {
      title: OTHER_LISTING_TITLE,
      slug: OTHER_LISTING_SLUG,
      description:
        'Seeded listing owned by the second sponsor. The talent already submitted once.',
      deadline: openDeadline,
      commitmentDate,
      status: 'OPEN',
      isPublished: true,
      publishedAt: new Date(),
      region: 'Global',
      type: 'bounty',
      token: 'USDC',
      rewardAmount: 100,
      rewards: REWARDS,
      skills: SKILLS,
      sponsorId: sponsor2.id,
      pocId: employer2User.id,
      pocSocials: employer2.email,
      isPrivate: false,
    },
  });

  await prisma.submission.create({
    data: {
      userId: talentUser.id,
      listingId: otherListing.id,
      link: 'https://example.com/e2e-other',
      status: 'Pending',
    },
  });
}
