import 'dotenv/config';

import { PrismaPg } from '@prisma/adapter-pg';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  assertStagingDatabaseUrl,
  databaseUrlHosts,
} from '../scripts/assert-staging-database-url.mjs';
import { QA_PUBLISHED_LISTING_SLUG } from '../scripts/qa-published-listing.mjs';
import { QA_TEMPLATE_BRIEF_HTML } from '../src/features/listing-builder/utils/brief';
import { Prisma, PrismaClient } from '../src/generated/prisma/client';
import { lower } from '../src/utils/normalize';

/**
 * User column that stores the login subject. Change this constant when auth changes.
 */
export const AUTH_SUBJECT_FIELD = 'privyDid' as const;

const PUBLISHED_AT = new Date('2026-04-01T00:00:00.000Z');
const PAST_DEADLINE = new Date('2026-05-01T00:00:00.000Z');
const WINNERS_AT = new Date('2026-05-15T00:00:00.000Z');
const FUTURE_DEADLINE = new Date('2026-12-31T00:00:00.000Z');
const SKILLS = [{ skills: 'Frontend', subskills: ['React'] }];
const ELIGIBILITY = [
  { order: 1, question: 'What would you ship first?', type: 'text' },
] as const;
const PAYOUT = {
  token: 'USDC',
  rewardAmount: 500,
  usdValue: 500,
  rewards: { '1': 500 },
  skills: SKILLS,
  region: 'Global',
  pocSocials: 'qa-poc@example.com',
} as const;
const WINNERS_PENDING_REWARDS = { '1': 300, '2': 200 } as const;
/** Devnet fixtures for I242-17 / I109-7. Public addresses only. See docs/dev-staging-data.md. */
const DEVNET_USDC_MINT = 'DWHUDSnSc2UfVvDTHjA8navcFSaXFyiJNuwibrvB1GT4';
const QA_TALENT_1_WALLET = '3EeR2qZjsvSAsrEDoqn8JDaXMyt6jESmkj514YAuu4rt';
const PAID_PROJECT_REWARDS = { '1': 800 } as const;
const QA_SHARE_CARD_LONG_TITLE_HEAD =
  'QA share-card title of exactly three hundred characters. ';

/**
 * Published Alpha listing title of exactly 300 characters for I274-5.
 */
export const QA_SHARE_CARD_LONG_TITLE = `${QA_SHARE_CARD_LONG_TITLE_HEAD}${'x'.repeat(
  300 - QA_SHARE_CARD_LONG_TITLE_HEAD.length,
)}`;

/**
 * Published Alpha listing title with Arabic script and Krio for I274-5.
 */
export const QA_SHARE_CARD_NON_LATIN_TITLE =
  'مهمة مدفوعة: Mek wi tek di wok kam';

const seedId = (n: number): string =>
  `00000000-0000-4000-a000-${n.toString(16).padStart(12, '0')}`;

const ID = {
  admin: seedId(1),
  sA: seedId(0x10),
  sB: seedId(0x11),
  sC: seedId(0x12),
  mA: seedId(0x20),
  mB: seedId(0x21),
  mC: seedId(0x22),
  t1: seedId(0x30),
  t2: seedId(0x31),
  t3: seedId(0x32),
  l1: seedId(0x40),
  l2: seedId(0x41),
  l3: seedId(0x42),
  l4: seedId(0x43),
  l5: seedId(0x44),
  l6: seedId(0x45),
  l7: seedId(0x46),
  l8: seedId(0x47),
  l9: seedId(0x48),
  l10: seedId(0x49),
  tmplB: seedId(0x50),
  tmplP: seedId(0x51),
  usdc: seedId(0x60),
  subW: seedId(0x70),
  subR: seedId(0x71),
  subP1: seedId(0x72),
  subP2: seedId(0x73),
  subPay: seedId(0x74),
  c1: seedId(0x80),
  c2: seedId(0x81),
  c3: seedId(0x82),
  cr1: seedId(0x90),
  cr2: seedId(0x91),
  cr3: seedId(0x92),
} as const;

export const TALENT_REFERRAL_CODE = 'qarefer';

const creditMonthUtc = (): Date => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
};

export type SeedCounts = {
  readonly users: number;
  readonly sponsors: number;
  readonly listings: number;
  readonly templates: number;
  readonly tokens: number;
  readonly comments: number;
  readonly submissions: number;
  readonly memberships: number;
  readonly credits: number;
};

type AuthSubjectWrite = Record<typeof AUTH_SUBJECT_FIELD, string>;

/**
 * Map an optional env subject onto the User auth-subject column.
 * Unset or blank values write a synthetic `seed:<key>` so the user stays unlinked.
 */
export function authSubjectFor(
  envValue: string | undefined,
  unlinkedKey: string,
): string {
  const trimmed = envValue?.trim();
  if (trimmed !== undefined && trimmed.length > 0) {
    return trimmed;
  }
  return `seed:${unlinkedKey}`;
}

export function authSubjectWrite(
  envValue: string | undefined,
  unlinkedKey: string,
): AuthSubjectWrite {
  return { [AUTH_SUBJECT_FIELD]: authSubjectFor(envValue, unlinkedKey) };
}

/**
 * Map an optional Privy test email onto a seed user.
 * Unset or blank values write `{fallbackKey}@example.com`.
 */
export function seedEmailFor(
  envValue: string | undefined,
  fallbackKey: string,
): string {
  const trimmed = envValue?.trim();
  if (trimmed !== undefined && trimmed.length > 0) {
    return lower(trimmed);
  }
  return lower(`${fallbackKey}@example.com`);
}

function canonicalHost(host: string): string {
  return host.replace(/-pooler(?=\.|$)/i, '').toLowerCase();
}

function canonicalDatabaseHosts(url: string | undefined): readonly string[] {
  return databaseUrlHosts(url)
    .map(canonicalHost)
    .filter((host) => host.length > 0);
}

const envIs = (key: string, value: string): boolean =>
  process.env[key]?.trim() === value;

const envIsProduction = (key: string): boolean =>
  process.env[key]?.trim().toLowerCase() === 'production';

export function assertSeedAllowed(): void {
  if (!envIs('SEED_ALLOW', 'staging')) {
    throw new Error('Refusing to seed: set SEED_ALLOW=staging');
  }
  if (
    envIsProduction('NODE_ENV') ||
    envIsProduction('VERCEL_ENV') ||
    envIsProduction('APP_ENV')
  ) {
    throw new Error('Refusing to seed: production environment');
  }
  const dbUrl = process.env.DATABASE_URL;
  const productionHosts = canonicalDatabaseHosts(
    process.env.PRODUCTION_DATABASE_URL,
  );
  if (productionHosts.length > 0) {
    const dbHosts = canonicalDatabaseHosts(dbUrl);
    if (dbHosts.length === 0) {
      throw new Error(
        'Refusing to seed: DATABASE_URL host could not be compared to PRODUCTION_DATABASE_URL',
      );
    }
    const production = new Set(productionHosts);
    if (dbHosts.some((host) => production.has(host))) {
      throw new Error(
        'Refusing to seed: database host matches PRODUCTION_DATABASE_URL',
      );
    }
    return;
  }
  const staging = assertStagingDatabaseUrl(
    dbUrl,
    process.env.STAGING_NEON_ENDPOINT,
  );
  if (!staging.ok) {
    throw new Error(
      `Refusing to seed: PRODUCTION_DATABASE_URL is unset (${staging.reason})`,
    );
  }
}

function logSubjectLink(envName: string, envValue: string | undefined): void {
  if (envValue?.trim()) {
    console.log(`${envName} is set; linking the matching seed user`);
    return;
  }
  console.log(`${envName} is unset; creating the matching seed user unlinked`);
}

function logEmailOverride(envName: string, envValue: string | undefined): void {
  if (envValue?.trim()) {
    console.log(`${envName} is set; using it for the matching seed user email`);
    return;
  }
  console.log(`${envName} is unset; using the example.com fallback email`);
}

const upsert = async <TArgs>(
  delegate: { upsert: (args: TArgs) => Promise<unknown> },
  id: string,
  data: Record<string, unknown>,
): Promise<void> => {
  await delegate.upsert({
    where: { id },
    create: { id, ...data },
    update: data,
  } as TArgs);
};

/**
 * Announcing winners is one-shot. Re-seed must put `qa-winners-pending`
 * back to closed, submissions in, nothing picked: no winner positions, no
 * announced flags, no winner-announcement comments, no captured winner mail,
 * and no credit or referral rows announce wrote for this listing.
 */
async function resetWinnersPendingListing(prisma: PrismaClient): Promise<void> {
  const listingId = ID.l7;
  const submissionIds = [ID.subP1, ID.subP2];
  await prisma.creditLedger.deleteMany({
    where: { submissionId: { in: [...submissionIds] } },
  });
  await prisma.comment.deleteMany({
    where: { refId: listingId, type: 'WINNER_ANNOUNCEMENT' },
  });
  await prisma.emailLogs.deleteMany({
    where: { bountyId: listingId },
  });
  await prisma.resendLogs.deleteMany({
    where: {
      OR: [
        { subject: { contains: listingId } },
        { body: { contains: listingId } },
      ],
    },
  });
}

/**
 * Payment recording is append-only, so a re-seed puts the two winner
 * submissions back to unpaid with no entries. Scoped to fixed ids only.
 */
async function resetPaymentState(
  prisma: PrismaClient,
  submissionIds: readonly string[],
): Promise<void> {
  await prisma.submission.updateMany({
    where: { id: { in: [...submissionIds] } },
    data: {
      isPaid: false,
      paymentDetails: Prisma.DbNull,
      paymentSynced: false,
    },
  });
}

export async function countSeedRows(prisma: PrismaClient): Promise<SeedCounts> {
  const slug = { startsWith: 'qa-' } as const;
  const [
    users,
    sponsors,
    listings,
    templates,
    tokens,
    comments,
    submissions,
    memberships,
    credits,
  ] = await Promise.all([
    prisma.user.count({ where: { username: slug } }),
    prisma.sponsors.count({ where: { slug } }),
    prisma.bounties.count({ where: { slug } }),
    prisma.bountiesTemplates.count({ where: { slug } }),
    prisma.tokenMetadata.count({ where: { tokenSymbol: 'USDC' } }),
    prisma.comment.count({
      where: { id: { in: [ID.c1, ID.c2, ID.c3] } },
    }),
    prisma.submission.count({
      where: {
        id: { in: [ID.subW, ID.subR, ID.subP1, ID.subP2, ID.subPay] },
      },
    }),
    prisma.userSponsors.count({
      where: { userId: { in: [ID.admin, ID.mA, ID.mB, ID.mC] } },
    }),
    prisma.creditLedger.count({
      where: { id: { in: [ID.cr1, ID.cr2, ID.cr3] } },
    }),
  ]);
  return {
    users,
    sponsors,
    listings,
    templates,
    tokens,
    comments,
    submissions,
    memberships,
    credits,
  };
}

export async function runSeed(prisma: PrismaClient): Promise<SeedCounts> {
  assertSeedAllowed();
  const talentSubject = process.env.SEED_TALENT_SUBJECT;
  const sponsorSubject = process.env.SEED_SPONSOR_SUBJECT;
  const adminSubject = process.env.SEED_ADMIN_SUBJECT;
  const talentEmail = process.env.PRIVY_TEST_TALENT_EMAIL;
  const businessEmail = process.env.PRIVY_TEST_BUSINESS_EMAIL;
  const adminEmail = process.env.PRIVY_TEST_ADMIN_EMAIL;
  logSubjectLink('SEED_TALENT_SUBJECT', talentSubject);
  logSubjectLink('SEED_SPONSOR_SUBJECT', sponsorSubject);
  logSubjectLink('SEED_ADMIN_SUBJECT', adminSubject);
  logEmailOverride('PRIVY_TEST_TALENT_EMAIL', talentEmail);
  logEmailOverride('PRIVY_TEST_BUSINESS_EMAIL', businessEmail);
  logEmailOverride('PRIVY_TEST_ADMIN_EMAIL', adminEmail);

  await prisma.tokenMetadata.upsert({
    where: { tokenSymbol: 'USDC' },
    create: {
      id: ID.usdc,
      tokenName: 'USD Coin',
      tokenSymbol: 'USDC',
      mintAddress: DEVNET_USDC_MINT,
      icon: '/assets/dollar.svg',
      decimals: 6,
      sortOrder: 0,
      isActive: true,
    },
    update: {
      tokenName: 'USD Coin',
      mintAddress: DEVNET_USDC_MINT,
      icon: '/assets/dollar.svg',
      decimals: 6,
      isActive: true,
    },
  });

  for (const [id, name, slug] of [
    [ID.sA, 'QA Sponsor Alpha', 'qa-sponsor-alpha'],
    [ID.sB, 'QA Sponsor Beta', 'qa-sponsor-beta'],
  ] as const) {
    await upsert(prisma.sponsors, id, {
      name,
      slug: lower(slug),
      entityName: name,
      url: `https://${slug.slice(11)}.example.com`,
      industry: 'QA',
      isVerified: true,
      isActive: true,
      isArchived: false,
    });
  }

  await upsert(prisma.sponsors, ID.sC, {
    name: 'QA Sponsor Pending',
    slug: 'qa-sponsor-pending',
    entityName: 'QA Sponsor Pending',
    url: 'https://pending.example.com',
    industry: 'QA',
    isVerified: false,
    isActive: true,
    isArchived: false,
  });

  type UserRow = readonly [
    id: string,
    key: string,
    lastName: string,
    role: string,
    subject: string | undefined,
    emailEnv: string | undefined,
    sponsorId: string | null,
    isTalentFilled: boolean,
  ];
  const users: readonly UserRow[] = [
    [
      ID.admin,
      'qa-admin',
      'Admin',
      'GOD',
      adminSubject,
      adminEmail,
      ID.sA,
      true,
    ],
    [
      ID.mA,
      'qa-sponsor-alpha',
      'SponsorAlpha',
      'USER',
      sponsorSubject,
      businessEmail,
      ID.sA,
      false,
    ],
    [
      ID.mB,
      'qa-sponsor-beta',
      'SponsorBeta',
      'USER',
      undefined,
      undefined,
      ID.sB,
      false,
    ],
    [
      ID.mC,
      'qa-sponsor-pending',
      'SponsorPending',
      'USER',
      undefined,
      undefined,
      ID.sC,
      false,
    ],
    [
      ID.t1,
      'qa-talent-1',
      'TalentOne',
      'USER',
      talentSubject,
      talentEmail,
      null,
      true,
    ],
    [
      ID.t2,
      'qa-talent-2',
      'TalentTwo',
      'USER',
      undefined,
      undefined,
      null,
      true,
    ],
    [
      ID.t3,
      'qa-talent-3',
      'TalentThree',
      'USER',
      undefined,
      undefined,
      null,
      true,
    ],
  ];
  for (const [
    id,
    key,
    lastName,
    role,
    subject,
    emailEnv,
    sponsorId,
    isTalentFilled,
  ] of users) {
    await upsert(prisma.user, id, {
      email: seedEmailFor(emailEnv, key),
      username: lower(key),
      firstName: 'QA',
      lastName,
      role,
      currentSponsorId: sponsorId,
      isTalentFilled,
      isVerified: true,
      acceptedTOS: true,
      telegram: key.replaceAll('-', '_'),
      skills: isTalentFilled ? SKILLS : undefined,
      ...(id === ID.t1
        ? {
            referralCode: TALENT_REFERRAL_CODE,
            walletAddress: QA_TALENT_1_WALLET,
          }
        : {}),
      ...(id === ID.t2 ? { referredById: ID.t1 } : {}),
      ...authSubjectWrite(subject, key),
    });
  }

  for (const [userId, sponsorId] of [
    [ID.admin, ID.sA],
    [ID.mA, ID.sA],
    [ID.mA, ID.sB],
    [ID.mB, ID.sB],
    [ID.mC, ID.sC],
  ] as const) {
    await prisma.userSponsors.upsert({
      where: { userId_sponsorId: { userId, sponsorId } },
      create: { userId, sponsorId, role: 'ADMIN' },
      update: { role: 'ADMIN' },
    });
  }

  type ListingRow = readonly [
    id: string,
    slug: string,
    title: string,
    type: 'bounty' | 'project',
    sponsorId: string,
    pocId: string,
    flag: 'open' | 'winners' | 'draft' | 'closed',
  ];
  const listings: readonly ListingRow[] = [
    [
      ID.l1,
      QA_PUBLISHED_LISTING_SLUG,
      'QA open bounty',
      'bounty',
      ID.sA,
      ID.mA,
      'open',
    ],
    [
      ID.l2,
      'qa-open-project',
      'QA open project',
      'project',
      ID.sA,
      ID.mA,
      'open',
    ],
    [
      ID.l3,
      'qa-winners-bounty',
      'QA bounty with winners announced',
      'bounty',
      ID.sA,
      ID.mA,
      'winners',
    ],
    [
      ID.l4,
      'qa-draft-bounty',
      'QA draft bounty',
      'bounty',
      ID.sA,
      ID.mA,
      'draft',
    ],
    [
      ID.l5,
      'qa-open-bounty-beta',
      'QA open bounty beta',
      'bounty',
      ID.sB,
      ID.mB,
      'open',
    ],
    [
      ID.l6,
      'qa-open-project-beta',
      'QA open project beta',
      'project',
      ID.sB,
      ID.mB,
      'open',
    ],
    [
      ID.l7,
      'qa-winners-pending',
      'QA closed bounty awaiting winners',
      'bounty',
      ID.sA,
      ID.mA,
      'closed',
    ],
    [
      ID.l8,
      'qa-share-card-long-title',
      QA_SHARE_CARD_LONG_TITLE,
      'bounty',
      ID.sA,
      ID.mA,
      'open',
    ],
    [
      ID.l9,
      'qa-share-card-non-latin',
      QA_SHARE_CARD_NON_LATIN_TITLE,
      'bounty',
      ID.sA,
      ID.mA,
      'open',
    ],
    [
      ID.l10,
      'qa-paid-project',
      'QA paid project, winner paid in tranches',
      'project',
      ID.sA,
      ID.mA,
      'winners',
    ],
  ];
  for (const [id, slug, title, type, sponsorId, pocId, flag] of listings) {
    const winners = flag === 'winners';
    const draft = flag === 'draft';
    const closed = flag === 'closed';
    await upsert(prisma.bounties, id, {
      ...PAYOUT,
      ...(closed
        ? { rewards: WINNERS_PENDING_REWARDS, rewardAmount: 500, usdValue: 500 }
        : {}),
      ...(id === ID.l10
        ? { rewards: PAID_PROJECT_REWARDS, rewardAmount: 800, usdValue: 800 }
        : {}),
      title,
      slug: lower(slug),
      type,
      description: 'Synthetic QA listing. Not a real engagement.',
      status: 'OPEN',
      sponsorId,
      pocId,
      isPublished: !draft,
      isPrivate: false,
      isActive: true,
      isArchived: false,
      agentAccess: draft ? 'HUMAN_ONLY' : 'AGENT_ALLOWED',
      isWinnersAnnounced: winners,
      maxBonusSpots: 0,
      deadline: winners || closed ? PAST_DEADLINE : FUTURE_DEADLINE,
      publishedAt: draft ? null : PUBLISHED_AT,
      winnersAnnouncedAt: winners ? WINNERS_AT : null,
      compensationType: 'fixed',
      eligibility: type === 'project' ? ELIGIBILITY : undefined,
    });
  }

  for (const [id, slug, title, type] of [
    [ID.tmplB, 'qa-template-bounty', 'QA bounty template', 'bounty'],
    [ID.tmplP, 'qa-template-project', 'QA project template', 'project'],
  ] as const) {
    await upsert(prisma.bountiesTemplates, id, {
      ...PAYOUT,
      title,
      slug: lower(slug),
      type,
      description: QA_TEMPLATE_BRIEF_HTML,
      sponsorId: ID.sA,
      pocId: ID.mA,
      isActive: true,
      isArchived: false,
      isPublished: true,
    });
  }

  await upsert(prisma.submission, ID.subW, {
    userId: ID.t1,
    listingId: ID.l3,
    isWinner: true,
    winnerPosition: 1,
    rewardInUSD: 500,
    isActive: true,
    isArchived: false,
    status: 'Approved',
    link: 'https://winner.example.com/work',
  });
  await upsert(prisma.submission, ID.subR, {
    userId: ID.t2,
    listingId: ID.l3,
    isWinner: false,
    winnerPosition: null,
    rewardInUSD: 0,
    isActive: true,
    isArchived: false,
    status: 'Rejected',
    link: 'https://runner.example.com/work',
  });
  await upsert(prisma.submission, ID.subP1, {
    userId: ID.t1,
    listingId: ID.l7,
    isWinner: false,
    winnerPosition: null,
    rewardInUSD: 0,
    isActive: true,
    isArchived: false,
    isPaid: false,
    paymentDetails: null,
    paymentSynced: false,
    status: 'Pending',
    label: 'Unreviewed',
    link: 'https://pending-one.example.com/work',
  });
  await upsert(prisma.submission, ID.subP2, {
    userId: ID.t2,
    listingId: ID.l7,
    isWinner: false,
    winnerPosition: null,
    rewardInUSD: 0,
    isActive: true,
    isArchived: false,
    isPaid: false,
    paymentDetails: null,
    paymentSynced: false,
    status: 'Pending',
    label: 'Unreviewed',
    link: 'https://pending-two.example.com/work',
  });
  await resetWinnersPendingListing(prisma);
  await upsert(prisma.submission, ID.subPay, {
    userId: ID.t1,
    listingId: ID.l10,
    isWinner: true,
    winnerPosition: 1,
    rewardInUSD: 800,
    isActive: true,
    isArchived: false,
    status: 'Approved',
    link: 'https://paid-project.example.com/work',
  });
  await resetPaymentState(prisma, [ID.subW, ID.subPay]);

  for (const [id, authorId, refId, type, message] of [
    [ID.c1, ID.t1, ID.l1, 'NORMAL', 'Synthetic QA comment on the open bounty.'],
    [
      ID.c2,
      ID.mA,
      ID.l3,
      'WINNER_ANNOUNCEMENT',
      'Synthetic QA winner announcement.',
    ],
    [
      ID.c3,
      ID.t3,
      ID.l6,
      'NORMAL',
      'Synthetic QA comment on the beta project.',
    ],
  ] as const) {
    await upsert(prisma.comment, id, {
      authorId,
      refType: 'BOUNTY',
      refId,
      type,
      message,
      isActive: true,
      isArchived: false,
    });
  }

  const spentMonth = creditMonthUtc();
  for (const id of [ID.cr1, ID.cr2, ID.cr3]) {
    await upsert(prisma.creditLedger, id, {
      userId: ID.t3,
      type: 'SUBMISSION',
      change: -1,
      effectiveMonth: spentMonth,
    });
  }

  return countSeedRows(prisma);
}

function createPrismaClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (connectionString === undefined || connectionString.length === 0) {
    throw new Error('DATABASE_URL is required');
  }
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString, max: 5 }),
  });
}

async function main(): Promise<void> {
  const prisma = createPrismaClient();
  try {
    console.log(JSON.stringify(await runSeed(prisma)));
  } finally {
    await prisma.$disconnect();
  }
}

function invokedAsCli(): boolean {
  const entry = process.argv[1];
  if (entry === undefined) {
    return false;
  }
  return path.resolve(entry) === fileURLToPath(import.meta.url);
}

if (invokedAsCli()) {
  main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(message);
    process.exit(1);
  });
}
