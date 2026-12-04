import { prisma } from '@/prisma';

type ReportKind = 'LISTING' | 'SPAM_DISPUTE' | 'PERSON';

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

/**
 * Stores one listing report or spam dispute. There is no read path here.
 */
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
