import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { z } from 'zod';

import { clientIp } from '@/lib/client-ip';
import { getSiteUrl } from '@/lib/env';
import { reportListingRateLimiter } from '@/lib/ratelimit';
import { checkAndApplyRateLimitApp } from '@/lib/rateLimiterService';
import {
  createReport,
  findDuplicateListingReport,
  findListingForReport,
  listingReportUrl,
} from '@/lib/server/data/reports';
import logger from '@/lib/server/log';
import { PUBLIC_ROUTES } from '@/lib/server/public-routes';

const SUCCESS = {
  ok: true,
  message: 'Report notification sent successfully.',
};

const REPORT_LISTING_PATH = '/api/report-listing';
if (!PUBLIC_ROUTES.has(REPORT_LISTING_PATH)) {
  throw new Error(`${REPORT_LISTING_PATH} must stay on the public-route list`);
}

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

function isJsonContentType(request: NextRequest): boolean {
  const raw = request.headers.get('content-type');
  if (raw === null) {
    return false;
  }
  const mediaType = raw.split(';', 1)[0]?.trim().toLowerCase();
  return mediaType === 'application/json';
}

function siteOrigin(): string {
  return new URL(getSiteUrl()).origin;
}

function isCrossSiteRequest(request: NextRequest): boolean {
  const fetchSite = request.headers.get('sec-fetch-site');
  if (fetchSite !== null) {
    const site = fetchSite.trim().toLowerCase();
    if (site !== 'same-origin' && site !== 'none') {
      return true;
    }
  }
  const origin = request.headers.get('origin');
  if (origin === null) {
    return false;
  }
  try {
    return new URL(origin).origin !== siteOrigin();
  } catch {
    return true;
  }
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

  if (!isJsonContentType(request)) {
    return NextResponse.json(
      { error: 'Unsupported Media Type' },
      { status: 415 },
    );
  }

  if (isCrossSiteRequest(request)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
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

    const listingLimit = await checkAndApplyRateLimitApp({
      limiter: reportListingRateLimiter,
      identifier: `listing:${listing.id}`,
      routeName: 'report_listing_listing',
    });
    if (listingLimit) {
      return listingLimit;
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
