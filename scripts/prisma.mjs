import { PrismaPg } from '@prisma/adapter-pg';
import { readFileSync } from 'node:fs';

import { PrismaClient } from '../src/generated/prisma/client.ts';
import { pgAdapterConfig } from '../src/lib/server/pg-ssl.ts';

/**
 * Prisma client for maintenance scripts. Uses the pooled app URL.
 *
 * Usage: `node --env-file=.env scripts/seed-listings.mjs`
 */
export function getDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  try {
    const env = readFileSync(new URL('../.env', import.meta.url), 'utf8');
    const match = env.match(/^DATABASE_URL=["']?([^"'\n]+)["']?/m);
    if (match?.[1]) return match[1];
  } catch {
    /* ignore */
  }
  return undefined;
}

export function describeTarget(_url) {
  return 'postgres';
}

export function createPrisma() {
  const connectionString = getDatabaseUrl();
  if (!connectionString) {
    console.error(
      'DATABASE_URL is not set. Run with: node --env-file=.env <script>',
    );
    process.exit(1);
  }
  return new PrismaClient({
    adapter: new PrismaPg(pgAdapterConfig(connectionString)),
  });
}

export async function resolveSeedOwner(prisma) {
  let sponsorId = process.env.SEED_SPONSOR_ID;
  let sponsorName;
  if (!sponsorId) {
    const sponsors = await prisma.sponsors.findMany({
      select: { id: true, name: true },
      orderBy: { createdAt: 'asc' },
      take: 50,
    });
    const preferred =
      sponsors.find((sponsor) =>
        /christex|future of work|fow/i.test(sponsor.name),
      ) ?? sponsors[0];
    if (preferred) {
      sponsorId = preferred.id;
      sponsorName = preferred.name;
    }
  }
  if (!sponsorId) {
    return { sponsorId: undefined, pocId: undefined, sponsorName: undefined };
  }

  let pocId = process.env.SEED_POC_ID;
  if (!pocId) {
    const admin = await prisma.userSponsors.findFirst({
      where: { sponsorId, role: 'ADMIN' },
      select: { userId: true },
      orderBy: { createdAt: 'asc' },
    });
    pocId = admin?.userId;
  }
  if (!pocId) {
    const anyMember = await prisma.userSponsors.findFirst({
      where: { sponsorId },
      select: { userId: true },
      orderBy: { createdAt: 'asc' },
    });
    pocId = anyMember?.userId;
  }
  if (!pocId) {
    const anyUser = await prisma.user.findFirst({
      select: { id: true },
      orderBy: { createdAt: 'asc' },
    });
    pocId = anyUser?.id;
  }

  return { sponsorId, pocId, sponsorName };
}
