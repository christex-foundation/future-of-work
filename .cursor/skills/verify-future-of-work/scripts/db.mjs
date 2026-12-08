// SPDX-License-Identifier: AGPL-3.0-only
import { createPrisma } from '../../../../scripts/prisma.mjs';

const OPEN_SLUG = 'qa-open-bounty';

async function status(prisma) {
  let version = '';
  try {
    const rows = await prisma.$queryRawUnsafe('SELECT version() AS version');
    version = String(rows?.[0]?.version ?? '');
  } catch {
    process.exit(3);
  }
  const rows = await prisma.bounties.count({ where: { slug: OPEN_SLUG } });
  return { version, slug: OPEN_SLUG, rows };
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
      isWinnersAnnounced: true,
    },
  });
  return listing;
}

const command = process.argv[2];
const arg = process.argv[3];
const prisma = createPrisma();

try {
  if (command === 'status') {
    process.stdout.write(`${JSON.stringify(await status(prisma))}\n`);
  } else if (command === 'row' && arg) {
    process.stdout.write(`${JSON.stringify(await row(prisma, arg))}\n`);
  } else {
    console.error('Usage: db.mjs status | row <slug>');
    process.exit(1);
  }
} finally {
  await prisma.$disconnect();
}
