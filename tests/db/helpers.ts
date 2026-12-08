import { randomUUID } from 'node:crypto';

import { prisma } from '@/prisma';
import { lower } from '@/utils/normalize';

export async function resetDb(): Promise<void> {
  await prisma.$executeRawUnsafe(`
    DO $$
    DECLARE
      stmt text;
    BEGIN
      SELECT 'TRUNCATE TABLE ' || string_agg(format('%I.%I', schemaname, tablename), ', ')
        || ' RESTART IDENTITY CASCADE'
        INTO stmt
      FROM pg_tables
      WHERE schemaname = 'public';
      IF stmt IS NOT NULL THEN
        EXECUTE stmt;
      END IF;
    END $$;
  `);
}

export const dbId = (): string => randomUUID();

export async function createUser(
  overrides: {
    readonly email?: string;
    readonly username?: string | null;
    readonly firstName?: string | null;
    readonly location?: string | null;
    readonly skills?: unknown;
    readonly role?: string;
    readonly currentSponsorId?: string | null;
    readonly isTalentFilled?: boolean;
  } = {},
) {
  const id = dbId();
  return prisma.user.create({
    data: {
      id,
      email: lower(overrides.email ?? `user-${id}@example.com`),
      username:
        overrides.username === undefined
          ? `user-${id.slice(0, 8)}`
          : overrides.username,
      firstName: overrides.firstName ?? 'Ada',
      lastName: 'Lovelace',
      privyDid: `privy:${id}`,
      location: overrides.location ?? null,
      skills: overrides.skills ?? undefined,
      role: overrides.role ?? 'USER',
      currentSponsorId: overrides.currentSponsorId ?? undefined,
      isTalentFilled: overrides.isTalentFilled ?? true,
    },
  });
}

export async function createSponsor(
  overrides: { readonly name?: string; readonly slug?: string } = {},
) {
  const id = dbId();
  return prisma.sponsors.create({
    data: {
      id,
      name: overrides.name ?? `Sponsor ${id.slice(0, 8)}`,
      slug: lower(overrides.slug ?? `sponsor-${id.slice(0, 8)}`),
      industry: 'Web3',
      isVerified: true,
      isActive: true,
    },
  });
}

export async function createListing(input: {
  readonly sponsorId: string;
  readonly pocId: string;
  readonly title?: string;
  readonly slug?: string;
  readonly skills?: unknown;
  readonly isPublished?: boolean;
  readonly isWinnersAnnounced?: boolean;
  readonly deadline?: Date | null;
  readonly region?: string;
  readonly type?: 'bounty' | 'project';
  readonly rewards?: Record<string, number>;
}) {
  const id = dbId();
  const rewards = input.rewards ?? { '1': 100 };
  return prisma.bounties.create({
    data: {
      id,
      title: input.title ?? `Listing ${id.slice(0, 8)}`,
      slug: lower(input.slug ?? `listing-${id.slice(0, 8)}`),
      sponsorId: input.sponsorId,
      pocId: input.pocId,
      skills: input.skills ?? [
        { skills: 'Design', subskills: ['Graphic Design'] },
      ],
      isPublished: input.isPublished ?? true,
      isPrivate: false,
      isActive: true,
      isArchived: false,
      isWinnersAnnounced: input.isWinnersAnnounced ?? false,
      status: 'OPEN',
      type: input.type ?? 'bounty',
      region: input.region ?? 'Global',
      deadline:
        input.deadline ?? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      token: 'USDC',
      rewardAmount: rewards['1'] ?? 100,
      usdValue: rewards['1'] ?? 100,
      rewards,
    },
  });
}

export async function createSubmission(input: {
  readonly userId: string;
  readonly listingId: string;
  readonly isWinner?: boolean;
  readonly winnerPosition?: number | null;
  readonly rewardInUSD?: number;
  readonly paymentDetails?: unknown;
}) {
  return prisma.submission.create({
    data: {
      id: dbId(),
      userId: input.userId,
      listingId: input.listingId,
      isWinner: input.isWinner ?? false,
      winnerPosition: input.winnerPosition ?? (input.isWinner ? 1 : null),
      rewardInUSD: input.rewardInUSD ?? 0,
      paymentDetails: input.paymentDetails ?? undefined,
      isActive: true,
      isArchived: false,
      status: 'Pending',
    },
  });
}

export async function enableScoutInvite(userId: string) {
  return prisma.emailSettings.create({
    data: {
      userId,
      category: 'scoutInvite',
    },
  });
}

export function pagesResponse(): {
  statusCode: number;
  body: unknown;
  status: (code: number) => unknown;
  json: (body: unknown) => unknown;
  send: (body: unknown) => unknown;
  end: (body?: unknown) => unknown;
  setHeader: (name: string, value: string) => unknown;
} {
  const response: {
    statusCode: number;
    body: unknown;
    status: (code: number) => unknown;
    json: (body: unknown) => unknown;
    send: (body: unknown) => unknown;
    end: (body?: unknown) => unknown;
    setHeader: (name: string, value: string) => unknown;
  } = {
    statusCode: 0,
    body: undefined,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: unknown) {
      this.body = body;
      return this;
    },
    send(body: unknown) {
      this.body = body;
      return this;
    },
    end(body?: unknown) {
      if (body !== undefined) {
        this.body = body;
      }
      return this;
    },
    setHeader() {
      return this;
    },
  };
  return response;
}
