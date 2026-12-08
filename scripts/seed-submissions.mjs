import { randomUUID } from 'crypto';

import { createPrisma, describeTarget, getDatabaseUrl } from './prisma.mjs';

// Seeds demo submissions onto a published bounty so you can try the grading +
// winner-announcement flow on /earn/dashboard/listings/[slug]/submissions.
//
// Submissions are left UNGRADED (status Pending, label Unreviewed, isWinner
// false) on purpose — you label them and pick winners in the UI, then hit
// "Announce Winners".
//
// Usage:
//   node --env-file=.env scripts/seed-submissions.mjs --dry-run
//   node --env-file=.env scripts/seed-submissions.mjs                 # insert
//   LISTING_SLUG=my-bounty node --env-file=.env scripts/seed-submissions.mjs
//   node --env-file=.env scripts/seed-submissions.mjs --clear         # remove seeded subs + reset announce state
//
// Env:
//   LISTING_SLUG  target a specific bounty by slug (else auto-picks the most
//                 recent OPEN, published, not-yet-announced bounty).
//   COUNT         how many submissions to create (default 6).

const DRY_RUN = process.argv.includes('--dry-run');
const CLEAR = process.argv.includes('--clear');
const SEED_MARKER = '[seed-demo]';
const COUNT = parseInt(process.env.COUNT || '6', 10);
const BONUS_REWARD_POSITION = 99;

// Sample submission content — varied so grading feels real.
const SAMPLES = [
  {
    link: 'https://x.com/demo_amina/status/1790000000000000001',
    tweet: 'https://x.com/demo_amina/status/1790000000000000001',
    otherInfo:
      'Posted across X, IG and TikTok. Kept it under 60s and focused on the core flow.',
  },
  {
    link: 'https://www.behance.net/gallery/demo-kofi-submission',
    tweet: null,
    otherInfo:
      'Full source files included in the link. Open to revisions on the colour palette.',
  },
  {
    link: 'https://demo-fatima.substack.com/p/the-piece',
    tweet: 'https://x.com/demo_fatima/status/1790000000000000003',
    otherInfo: '1,050 words, all sources linked at the bottom.',
  },
  {
    link: 'https://github.com/demo-musa/bounty-build',
    tweet: null,
    otherInfo:
      'Deployed preview in the README. Tests cover the happy path + 3 failure cases.',
  },
  {
    link: 'https://www.youtube.com/watch?v=demoSadia01',
    tweet: 'https://x.com/demo_sadia/status/1790000000000000005',
    otherInfo: 'Rough cut — happy to tighten the edit if shortlisted.',
  },
  {
    link: 'https://drive.google.com/demo-ibrahim-submission',
    tweet: null,
    otherInfo:
      'Includes both the print-ready and social versions plus the editable file.',
  },
  {
    link: 'https://x.com/demo_grace/status/1790000000000000007',
    tweet: 'https://x.com/demo_grace/status/1790000000000000007',
    otherInfo: 'Thread of 7 tweets, visuals attached.',
  },
  {
    link: 'https://demo-yusuf.framer.website',
    tweet: null,
    otherInfo: 'Mobile-first, optimised for slow connections.',
  },
];

// ---------------------------------------------------------------------------
// Connection
// ---------------------------------------------------------------------------

const databaseUrl = getDatabaseUrl();
const prisma = createPrisma();
const target = describeTarget(databaseUrl);
console.log(`Connected to ${target}${DRY_RUN ? ' (dry run)' : ''}`);

// ---------------------------------------------------------------------------
// Resolve target listing
// ---------------------------------------------------------------------------

let listing;
if (process.env.LISTING_SLUG) {
  const row = await prisma.bounties.findFirst({
    where: { slug: process.env.LISTING_SLUG },
    select: {
      id: true,
      title: true,
      slug: true,
      type: true,
      rewards: true,
      maxBonusSpots: true,
      pocId: true,
      isWinnersAnnounced: true,
      isPublished: true,
      isActive: true,
      sponsor: { select: { name: true } },
    },
  });
  listing = row ? { ...row, sponsorName: row.sponsor.name } : undefined;
  if (!listing) {
    console.error(`No bounty found with slug "${process.env.LISTING_SLUG}".`);
    await prisma.$disconnect();
    process.exit(1);
  }
} else {
  const row = await prisma.bounties.findFirst({
    where: {
      isPublished: true,
      isActive: true,
      isArchived: false,
      isWinnersAnnounced: false,
      status: 'OPEN',
      type: 'bounty',
    },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      title: true,
      slug: true,
      type: true,
      rewards: true,
      maxBonusSpots: true,
      pocId: true,
      isWinnersAnnounced: true,
      isPublished: true,
      isActive: true,
      sponsor: { select: { name: true } },
    },
  });
  listing = row ? { ...row, sponsorName: row.sponsor.name } : undefined;
  if (!listing) {
    console.error(
      'No OPEN, published, not-yet-announced bounty found. Publish one first, or pass LISTING_SLUG.',
    );
    await prisma.$disconnect();
    process.exit(1);
  }
}

const rewards = listing.rewards
  ? typeof listing.rewards === 'string'
    ? JSON.parse(listing.rewards)
    : listing.rewards
  : {};
const podiumSpots = Object.keys(rewards).filter(
  (k) => Number(k) !== BONUS_REWARD_POSITION,
).length;
const bonusSpots = rewards[BONUS_REWARD_POSITION]
  ? listing.maxBonusSpots || 0
  : 0;
const totalWinners = podiumSpots + bonusSpots;

console.log(
  `\nTarget bounty: "${listing.title}" (${listing.slug})\n` +
    `  Sponsor: ${listing.sponsorName}  —  log in as this sponsor to review\n` +
    `  Winners to select before announcing: ${totalWinners} (${podiumSpots} podium${bonusSpots ? ` + ${bonusSpots} bonus` : ''})\n`,
);

// ---------------------------------------------------------------------------
// Clear mode
// ---------------------------------------------------------------------------

if (CLEAR) {
  if (DRY_RUN) {
    const n = await prisma.submission.count({
      where: {
        listingId: listing.id,
        otherInfo: { contains: SEED_MARKER },
      },
    });
    console.log(
      `Would delete ${n} seeded submission(s) and reset announce state.`,
    );
  } else {
    const res = await prisma.submission.deleteMany({
      where: {
        listingId: listing.id,
        otherInfo: { contains: SEED_MARKER },
      },
    });
    await prisma.bounties.update({
      where: { id: listing.id },
      data: { isWinnersAnnounced: false, winnersAnnouncedAt: null },
    });
    await prisma.submission.updateMany({
      where: { listingId: listing.id },
      data: {
        isWinner: false,
        winnerPosition: null,
        status: 'Pending',
        label: 'Unreviewed',
        rewardInUSD: 0,
      },
    });
    console.log(
      `Deleted ${res.count} seeded submission(s) and reset announce state.`,
    );
  }
  await prisma.$disconnect();
  process.exit(0);
}

// ---------------------------------------------------------------------------
// Pick submitter users (distinct, not the POC, not already submitted)
// ---------------------------------------------------------------------------

const existingSubmitters = await prisma.submission.findMany({
  where: { listingId: listing.id },
  select: { userId: true },
});
const existingIds = existingSubmitters.map((row) => row.userId);
const users = await prisma.user.findMany({
  where: {
    id: {
      not: listing.pocId,
      ...(existingIds.length > 0 ? { notIn: existingIds } : {}),
    },
    username: { not: '' },
  },
  select: { id: true, username: true },
  orderBy: { createdAt: 'asc' },
  take: COUNT,
});

if (users.length === 0) {
  console.error('No eligible users found to author submissions.');
  await prisma.$disconnect();
  process.exit(1);
}
if (users.length < COUNT) {
  console.log(
    `Only ${users.length} eligible user(s) available (wanted ${COUNT}).`,
  );
}

// ---------------------------------------------------------------------------
// Insert submissions
// ---------------------------------------------------------------------------

let inserted = 0;
for (let i = 0; i < users.length; i++) {
  const u = users[i];
  const s = SAMPLES[i % SAMPLES.length];
  const otherInfo = `${s.otherInfo} ${SEED_MARKER}`;

  if (DRY_RUN) {
    inserted += 1;
    console.log(`  + submission by @${u.username} → ${s.link}`);
    continue;
  }

  await prisma.submission.create({
    data: {
      id: randomUUID(),
      link: s.link,
      tweet: s.tweet,
      otherInfo,
      status: 'Pending',
      label: 'Unreviewed',
      eligibilityAnswers: [],
      userId: u.id,
      listingId: listing.id,
      isWinner: false,
      isActive: true,
      isArchived: false,
      isPaid: false,
      rewardInUSD: 0,
    },
  });
  inserted += 1;
  console.log(`  ✓ submission by @${u.username}`);
}

console.log(
  `\nDone on ${target}: ${inserted} submission(s) ${DRY_RUN ? 'would be created' : 'created'}.\n` +
    `Open /earn/dashboard/listings/${listing.slug}/submissions to grade them, ` +
    `select ${totalWinners} winner(s), then Announce Winners.`,
);
await prisma.$disconnect();
