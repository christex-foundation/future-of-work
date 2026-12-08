import { prisma } from '@/prisma';

type ReportKind = 'LISTING' | 'SPAM_DISPUTE' | 'PERSON';

const LISTING_REPORT_DEDUPE_WINDOW_MS = 24 * 60 * 60 * 1000;

export type CreateReportInput = {
  readonly kind: ReportKind;
  readonly reporterEmail: string;
  readonly userId: string | null;
  readonly listingTitle: string | null;
  readonly listingUrl: string | null;
  readonly listingType: string | null;
  readonly submissionId: string | null;
  readonly reason: string | null;
  readonly details: string | null;
};

export type ListingForReport = {
  readonly id: string;
  readonly title: string;
  readonly slug: string;
  readonly type: string;
};

export function listingReportUrl(slug: string): string {
  return `${process.env.NEXT_PUBLIC_SITE_URL}/earn/listing/${slug}/`;
}

export async function findListingForReport(
  listingId: string,
): Promise<ListingForReport | null> {
  return prisma.bounties.findFirst({
    where: {
      id: listingId,
      isPublished: true,
      isPrivate: false,
      isActive: true,
      isArchived: false,
    },
    select: { id: true, title: true, slug: true, type: true },
  });
}

export async function findDuplicateListingReport(input: {
  readonly reporterEmail: string;
  readonly reason: string;
  readonly details: string | null;
  readonly listingUrl: string;
}): Promise<{ readonly id: string } | null> {
  return prisma.report.findFirst({
    where: {
      kind: 'LISTING',
      reporterEmail: input.reporterEmail,
      reason: input.reason,
      details: input.details,
      listingUrl: input.listingUrl,
      createdAt: {
        gte: new Date(Date.now() - LISTING_REPORT_DEDUPE_WINDOW_MS),
      },
    },
    select: { id: true },
  });
}

export async function createReport(input: CreateReportInput): Promise<{
  readonly id: string;
}> {
  const row = await prisma.report.create({
    data: {
      kind: input.kind,
      reporterEmail: input.reporterEmail,
      userId: input.userId,
      listingTitle: input.listingTitle,
      listingUrl: input.listingUrl,
      listingType: input.listingType,
      submissionId: input.submissionId,
      reason: input.reason,
      details: input.details,
    },
    select: { id: true },
  });
  return row;
}
