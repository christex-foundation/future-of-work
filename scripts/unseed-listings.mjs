import { readFileSync } from 'node:fs';

import { createPrisma, describeTarget, getDatabaseUrl } from './prisma.mjs';

// Removes exactly the rows inserted by seed-listings.mjs.
// Reads scripts/.seeded-listings-ids.json written by that script.
//
// Usage:
//   DATABASE_URL='postgresql://...' node scripts/unseed-listings.mjs
//   node --env-file=.env scripts/unseed-listings.mjs

const databaseUrl = getDatabaseUrl();
const prisma = createPrisma();

let saved;
try {
  saved = JSON.parse(
    readFileSync(
      new URL('./.seeded-listings-ids.json', import.meta.url),
      'utf8',
    ),
  );
} catch {
  console.error(
    'scripts/.seeded-listings-ids.json not found — nothing to unseed.',
  );
  process.exit(1);
}

console.log(`Connected to ${describeTarget(databaseUrl)}`);

const listingIds = saved.listings.map((listing) => listing.id);

if (listingIds.length) {
  const submissions = await prisma.submission.deleteMany({
    where: { listingId: { in: listingIds } },
  });
  const subscribers = await prisma.subscribeBounty.deleteMany({
    where: { listingId: { in: listingIds } },
  });
  const listings = await prisma.bounties.deleteMany({
    where: { id: { in: listingIds } },
  });
  console.log(
    `✓ Removed ${listings.count} listing(s), ${submissions.count} submission(s), ${subscribers.count} subscriber(s)`,
  );
}

if (saved.poc) {
  await prisma.userSponsors.deleteMany({ where: { userId: saved.poc } });
  await prisma.user.deleteMany({ where: { id: saved.poc } });
  console.log(`✓ Removed PoC user`);
}

if (saved.sponsor) {
  await prisma.sponsors.deleteMany({ where: { id: saved.sponsor } });
  console.log(`✓ Removed sponsor`);
}

console.log('\nDone — all seeded rows removed.');
await prisma.$disconnect();
