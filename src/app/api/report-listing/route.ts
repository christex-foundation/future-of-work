import { type NextRequest, NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { z } from 'zod';

import { clientIp } from '@/lib/client-ip';
import { reportListingRateLimiter } from '@/lib/ratelimit';
import { checkAndApplyRateLimitApp } from '@/lib/rateLimiterService';
import {
  createReport,
  findDuplicateListingReport,
  findListingForReport,
  listingReportUrl,
} from '@/lib/server/data/reports';
import logger from '@/lib/server/log';

const SUCCESS = {
  ok: true,
  message: 'Report notification sent successfully.',
};

function invalidRequest(): NextResponse {
  return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
}

const withoutNul = (max: number): z.ZodType<string> =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((value) => !value.includes('\0'));

const reportListingSchema = z.object({
  listingId: withoutNul(128),
  userEmail: z
    .string()
    .trim()
    .toLowerCase()
    .max(255)
    .email()
    .refine((value) => !value.includes('\0')),
  reasonTitle: withoutNul(255),
  reasonSubtext: z
    .string()
    .trim()
    .max(2000)
    .refine((value) => !value.includes('\0'))
    .optional(),
});

export type ReportListingPayload = z.infer<typeof reportListingSchema>;

function hashEmail(email: string): string {
  return createHash('sha256').update(email).digest('hex');
}

function requestIp(request: NextRequest): string {
  return clientIp({
    headers: request.headers,
    socketAddress: undefined,
  });
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const ipLimit = await checkAndApplyRateLimitApp({
    limiter: reportListingRateLimiter,
    identifier: `ip:${requestIp(request)}`,
    routeName: 'report_listing_ip',
  });
  if (ipLimit) {
    return ipLimit;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return invalidRequest();
  }

  const parsed = reportListingSchema.safeParse(body);
  if (!parsed.success) {
    return invalidRequest();
  }

  const payload = parsed.data;

  try {
    const listing = await findListingForReport(payload.listingId);
    if (listing === null) {
      return invalidRequest();
    }

    const emailLimit = await checkAndApplyRateLimitApp({
      limiter: reportListingRateLimiter,
      identifier: `email:${hashEmail(payload.userEmail)}`,
      routeName: 'report_listing_email',
    });
    if (emailLimit) {
      return emailLimit;
    }

    const listingUrl = listingReportUrl(listing.slug);
    const duplicate = await findDuplicateListingReport({
      reporterEmail: payload.userEmail,
      reason: payload.reasonTitle,
      details: payload.reasonSubtext ?? null,
      listingUrl,
    });
    if (duplicate !== null) {
      return NextResponse.json(SUCCESS);
    }

    await createReport({
      kind: 'LISTING',
      reporterEmail: payload.userEmail,
      userId: null,
      listingTitle: listing.title,
      listingUrl,
      listingType: listing.type,
      submissionId: null,
      reason: payload.reasonTitle,
      details: payload.reasonSubtext ?? null,
    });
    return NextResponse.json(SUCCESS);
  } catch (error) {
    logger.error(error);
    return NextResponse.json(
      { error: 'Internal Server Error' },
      { status: 500 },
    );
  }
}
