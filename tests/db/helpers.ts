import { randomUUID } from 'node:crypto';

import { prisma } from '@/prisma';
import type { InputJsonValue } from '@/prisma/internal/prismaNamespace';
import type { SubmissionUncheckedCreateInput } from '@/prisma/models/Submission';
import type { UserUncheckedCreateInput } from '@/prisma/models/User';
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
    readonly email?: string | undefined;
    readonly username?: string | null | undefined;
    readonly firstName?: string | null | undefined;
    readonly location?: string | null | undefined;
    readonly skills?: InputJsonValue | undefined;
    readonly role?: string | undefined;
    readonly currentSponsorId?: string | null | undefined;
    readonly isTalentFilled?: boolean | undefined;
  } = {},
) {
  const id = dbId();
  const data: UserUncheckedCreateInput = {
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
    role: overrides.role ?? 'USER',
    isTalentFilled: overrides.isTalentFilled ?? true,
  };
  if (overrides.skills !== undefined) {
    data.skills = overrides.skills;
  }
  if (overrides.currentSponsorId !== undefined) {
    data.currentSponsorId = overrides.currentSponsorId;
  }
  return prisma.user.create({
    data,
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
  readonly title?: string | undefined;
  readonly slug?: string | undefined;
  readonly skills?: unknown | undefined;
  readonly isPublished?: boolean | undefined;
  readonly isWinnersAnnounced?: boolean | undefined;
  readonly deadline?: Date | null | undefined;
  readonly region?: string | undefined;
  readonly type?: 'bounty' | 'project' | undefined;
  readonly rewards?: Record<string, number> | undefined;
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
  readonly isWinner?: boolean | undefined;
  readonly winnerPosition?: number | null | undefined;
  readonly rewardInUSD?: number | undefined;
  readonly paymentDetails?: InputJsonValue | undefined;
}) {
  const data: SubmissionUncheckedCreateInput = {
    id: dbId(),
    userId: input.userId,
    listingId: input.listingId,
    isWinner: input.isWinner ?? false,
    winnerPosition: input.winnerPosition ?? (input.isWinner ? 1 : null),
    rewardInUSD: input.rewardInUSD ?? 0,
    isActive: true,
    isArchived: false,
    status: 'Pending',
  };
  if (input.paymentDetails !== undefined) {
    data.paymentDetails = input.paymentDetails;
  }
  return prisma.submission.create({
    data,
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
