import { type NextRequest, NextResponse } from 'next/server';
import { z, ZodError } from 'zod';

import logger from '@/lib/server/log';
import { createReport } from '@/lib/server/data/reports';

const reportListingSchema = z.object({
  listingTitle: z.string().min(1, 'Listing title is required'),
  listingUrl: z.string().url('A valid listing URL is required'),
  reasonTitle: z.string().min(1, 'Reason for reporting is required'),
  userEmail: z.string().email('A valid user email is required'),
  reasonSubtext: z.string().optional(),
});

export type ReportListingPayload = z.infer<typeof reportListingSchema>;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const payload = reportListingSchema.parse(body);
    await createReport({
      kind: 'LISTING',
      reporterEmail: payload.userEmail,
      userId: null,
      listingTitle: payload.listingTitle,
      listingUrl: payload.listingUrl,
      listingType: null,
      submissionId: null,
      reason: payload.reasonTitle,
      details: payload.reasonSubtext ?? null,
    });
    return NextResponse.json({
      ok: true,
      message: 'Report notification sent successfully.',
    });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: 'Invalid payload', details: error.errors },
        { status: 400 },
      );
    }
    logger.error(error);
    return NextResponse.json(
      { error: 'Internal Server Error' },
      { status: 500 },
    );
  }
}
