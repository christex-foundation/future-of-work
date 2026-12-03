import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from '../../../../src/generated/prisma/client.ts';

const SPONSOR_SLUG = 'e2e-sponsor';
const COMPLETED_TITLE = 'E2E Completed Listing';
const COMPLETED_SLUG = 'e2e-completed';
const TALENT_USERNAME = 'e2e-talent';
const EMPLOYER_USERNAME = 'e2e-employer';
const WORKER_SLOTS = [0, 1];
const OPEN_SLUG = 'e2e-submit-0';

function submitTitle(workerIndex) {
  return `E2E Open Listing ${workerIndex}`;
}

function submitSlug(workerIndex) {
  return `e2e-submit-${workerIndex}`;
}

function reviewTitle(workerIndex) {
  return `E2E Review Listing ${workerIndex}`;
}

function reviewSlug(workerIndex) {
  return `e2e-review-${workerIndex}`;
}

function accountFromEnv(emailName, didName, placeholderEmail, placeholderDid) {
  const email = process.env[emailName]?.trim().toLowerCase() || placeholderEmail;
  const privyDid = process.env[didName]?.trim() || placeholderDid;
  return { email, privyDid };
}

function daysFromNow(days) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

function createPrisma() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error('DATABASE_URL is not set.');
    process.exit(2);
  }
  const url = new URL(databaseUrl);
  const adapter = new PrismaMariaDb({
    host: url.hostname,
    port: Number.parseInt(url.port, 10) || 3306,
    user: decodeURIComponent(url.username),
    password: url.password ? decodeURIComponent(url.password) : undefined,
    database: url.pathname.slice(1),
    connectionLimit: 2,
  });
  return new PrismaClient({ adapter });
}

async function schemaReady(prisma) {
  try {
    await prisma.$queryRawUnsafe('SELECT 1 AS ok FROM `User` LIMIT 1');
    return true;
  } catch {
    return false;
  }
}

async function resetE2eRows(prisma, emails, dids) {
  await prisma.creditLedger.deleteMany({
    where: { user: { username: { in: [TALENT_USERNAME, EMPLOYER_USERNAME] } } },
  });
  await prisma.submission.deleteMany({
    where: { listing: { slug: { startsWith: 'e2e-' } } },
  });
  await prisma.bounties.deleteMany({
    where: { slug: { startsWith: 'e2e-' } },
  });
  await prisma.userSponsors.deleteMany({
    where: { sponsor: { slug: SPONSOR_SLUG } },
  });
  await prisma.user.deleteMany({
    where: {
      OR: [
        { email: { in: emails } },
        { privyDid: { in: dids } },
        { username: { in: [TALENT_USERNAME, EMPLOYER_USERNAME] } },
      ],
    },
  });
  await prisma.sponsors.deleteMany({
    where: { slug: SPONSOR_SLUG },
  });
}

async function seed(prisma) {
  const talent = accountFromEnv(
    'PRIVY_TEST_TALENT_EMAIL',
    'PRIVY_TEST_TALENT_DID',
    'talent.e2e@example.com',
    'did:privy:e2e-talent',
  );
  const employer = accountFromEnv(
    'PRIVY_TEST_EMPLOYER_EMAIL',
    'PRIVY_TEST_EMPLOYER_DID',
    'employer.e2e@example.com',
    'did:privy:e2e-employer',
  );
  const emails = [
    talent.email,
    employer.email,
    'talent.e2e@example.com',
    'employer.e2e@example.com',
  ];
  const dids = [
    talent.privyDid,
    employer.privyDid,
    'did:privy:e2e-talent',
    'did:privy:e2e-employer',
  ];

  await resetE2eRows(prisma, emails, dids);

  const sponsor = await prisma.sponsors.create({
    data: {
      name: 'E2E Sponsor',
      slug: SPONSOR_SLUG,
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

  const openDeadline = daysFromNow(14);
  const commitmentDate = daysFromNow(28);
  const skills = [{ skills: 'Frontend', subskills: ['React'] }];
  const rewards = { 1: 100 };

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
        rewards,
        skills,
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
        description: 'Seeded listing with one submission for the review journey.',
        deadline: openDeadline,
        commitmentDate,
        status: 'OPEN',
        isPublished: true,
        publishedAt: new Date(),
        region: 'Global',
        type: 'bounty',
        token: 'USDC',
        rewardAmount: 100,
        rewards,
        skills,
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
      description: 'Seeded completed listing so the open filter has something to hide.',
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
      rewards,
      skills,
      sponsorId: sponsor.id,
      pocId: employerUser.id,
      pocSocials: employer.email,
      isPrivate: false,
    },
  });

  process.stdout.write(`seeded slug=${OPEN_SLUG} sponsor=${SPONSOR_SLUG}\n`);
}

async function status(prisma) {
  const versionRows = await prisma.$queryRawUnsafe('SELECT VERSION() AS version');
  const version = versionRows[0]?.version ?? '';
  const rows = await prisma.bounties.count({ where: { slug: OPEN_SLUG } });
  process.stdout.write(`${JSON.stringify({ version, slug: OPEN_SLUG, rows })}\n`);
}

async function row(prisma, slug) {
  const listing = await prisma.bounties.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      title: true,
      status: true,
      isPublished: true,
      type: true,
    },
  });
  process.stdout.write(`${JSON.stringify(listing)}\n`);
}

const command = process.argv[2];
const prisma = createPrisma();

try {
  if (command === 'seed') {
    if (!(await schemaReady(prisma))) {
      console.error('schema-missing');
      process.exit(3);
    }
    await seed(prisma);
  } else if (command === 'status') {
    if (!(await schemaReady(prisma))) {
      console.error('schema-missing');
      process.exit(3);
    }
    await status(prisma);
  } else if (command === 'row') {
    const slug = process.argv[3];
    if (!slug) {
      console.error('Pass a slug.');
      process.exit(2);
    }
    await row(prisma, slug);
  } else {
    console.error('Usage: node db.mjs <seed|status|row> [slug]');
    process.exit(2);
  }
} finally {
  await prisma.$disconnect();
}
