import { headers } from 'next/headers';
import { type NextRequest, NextResponse } from 'next/server';
import { unfurl } from 'unfurl.js';

import { clientIp } from '@/lib/client-ip';
import { ogMetadataRateLimiter } from '@/lib/ratelimit';
import { checkAndApplyRateLimitApp } from '@/lib/rateLimiterService';
import { internalErrorBody } from '@/lib/server/api-error';
import logger from '@/lib/server/log';
// nosemgrep: christex.scs.rule1.no-db-in-routes -- ADR-0028 data layer
import { prisma } from '@/prisma';
import { getCloudinaryFetchUrl } from '@/utils/cloudinary';
import { isSafeRemoteUrl, safeRemoteFetch } from '@/utils/safeRemoteFetch';
import { safeStringify } from '@/utils/safeStringify';

import { getUserSession } from '@/features/auth/utils/getUserSession';

const OG_FETCH_HEADERS = {
  Accept: 'text/html, application/xhtml+xml',
  'User-Agent': 'facebookexternalhit',
};
const OG_FETCH_TIMEOUT_MS = 5000;
const OG_MAX_RESPONSE_BYTES = 1024 * 1024;

type OgRecord = {
  readonly id: string;
  readonly link: string | null;
  readonly ogImage: string | null;
};

function getRequestIp(request: NextRequest): string {
  return clientIp({
    headers: request.headers,
    socketAddress: undefined,
  });
}

async function ogImageForLink(link: string | null): Promise<string> {
  if (!link) return 'error';

  let parsed: URL;
  try {
    parsed = new URL(link);
  } catch {
    return 'error';
  }

  if (!(await isSafeRemoteUrl(parsed))) return 'error';

  try {
    const metadata = await unfurl(parsed.toString(), {
      oembed: false,
      follow: 0,
      timeout: OG_FETCH_TIMEOUT_MS,
      size: OG_MAX_RESPONSE_BYTES,
      headers: OG_FETCH_HEADERS,
      fetch: (targetUrl: string) =>
        safeRemoteFetch(targetUrl, {
          headers: OG_FETCH_HEADERS,
          timeoutMs: OG_FETCH_TIMEOUT_MS,
          maxResponseBytes: OG_MAX_RESPONSE_BYTES,
        }),
    });
    const imageUrl = metadata.open_graph?.images?.[0]?.url;
    if (!imageUrl) return 'error';
    return getCloudinaryFetchUrl(imageUrl) ?? 'error';
  } catch (error: unknown) {
    logger.warn(
      `OG image lookup failed for ${parsed.toString()}: ${safeStringify(error)}`,
    );
    return 'error';
  }
}

async function storeOgImage(
  type: 'submission' | 'pow',
  record: OgRecord,
): Promise<NextResponse> {
  if (record.ogImage && record.ogImage !== 'error') {
    logger.warn(`OG image already exists for ${type} ${record.id}`);
    return NextResponse.json({
      success: false,
      error: 'Image already exists',
    });
  }

  const ogImage = await ogImageForLink(record.link);
  if (type === 'submission') {
    await prisma.submission.update({
      where: { id: record.id },
      data: { ogImage },
    });
  } else {
    await prisma.poW.update({
      where: { id: record.id },
      data: { ogImage },
    });
  }

  logger.info(`Stored ogImage for ${type} ${record.id}`);
  return NextResponse.json({ success: true });
}

// nosemgrep: christex.scs.rule1.deny-by-default -- session via getUserSession/validateSession; requireAuth later
export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const headersList = await headers();
    const sessionResponse = await getUserSession(headersList);

    if (sessionResponse.status !== 200 || !sessionResponse.data) {
      logger.warn(`Authentication failed: ${sessionResponse.error}`);
      return NextResponse.json(
        { error: sessionResponse.error },
        { status: sessionResponse.status },
      );
    }

    const rateLimitResponse = await checkAndApplyRateLimitApp({
      limiter: ogMetadataRateLimiter,
      identifier: `${sessionResponse.data.userId}:${getRequestIp(request)}`,
      routeName: 'og_update',
    });
    if (rateLimitResponse) return rateLimitResponse;

    // nosemgrep: christex.scs.rule6.raw-json-unparsed -- body validated downstream; Rule 6 schema later
    const body = await request.json();
    const type = body?.type;
    const id = body?.id;
    logger.debug(
      `OG update requested: ${safeStringify({ type, id, ignoredUrl: typeof body?.url === 'string' })}`,
    );

    if (
      (type !== 'submission' && type !== 'pow') ||
      typeof id !== 'string' ||
      id.length === 0
    ) {
      logger.warn('Missing required fields');
      return NextResponse.json(
        { success: false, error: 'Missing required fields' },
        { status: 400 },
      );
    }

    if (type === 'submission') {
      const submission = await prisma.submission.findUnique({
        where: { id },
        select: { id: true, ogImage: true, link: true },
      });
      if (!submission) {
        return NextResponse.json(
          { success: false, error: 'Submission not found' },
          { status: 404 },
        );
      }
      return storeOgImage('submission', submission);
    }

    const pow = await prisma.poW.findUnique({
      where: { id },
      select: { id: true, ogImage: true, link: true },
    });
    if (!pow) {
      return NextResponse.json(
        { success: false, error: 'PoW not found' },
        { status: 404 },
      );
    }
    return storeOgImage('pow', pow);
  } catch (error: unknown) {
    return NextResponse.json(internalErrorBody(error), { status: 500 });
  }
}
