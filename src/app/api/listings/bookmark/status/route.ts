import { headers } from 'next/headers';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';

import { internalErrorBody } from '@/lib/server/api-error';
import logger from '@/lib/server/log';
import { PUBLIC_ROUTES } from '@/lib/server/public-routes';
import { prisma } from '@/prisma';
import { safeStringify } from '@/utils/safeStringify';

import { getUserSession } from '@/features/auth/utils/getUserSession';

const BookmarkStatusQuerySchema = z.object({
  listingId: z.string().min(1),
});

const BOOKMARK_STATUS_PATH = '/api/listings/bookmark/status';
if (!PUBLIC_ROUTES.has(BOOKMARK_STATUS_PATH)) {
  throw new Error(`${BOOKMARK_STATUS_PATH} must stay on the public-route list`);
}

export async function GET(request: NextRequest) {
  const queryEntries = Object.fromEntries(
    request.nextUrl.searchParams.entries(),
  );
  logger.debug(`Request query: ${safeStringify(queryEntries)}`);

  try {
    const listingId = request.nextUrl.searchParams.get('listingId');
    const parsed = BookmarkStatusQuerySchema.safeParse({ listingId });

    if (!parsed.success) {
      return NextResponse.json(
        { message: 'Invalid listingId' },
        { status: 400 },
      );
    }

    logger.debug(
      `Fetching bookmark status for listing ID: ${parsed.data.listingId}`,
    );
    const result = await prisma.subscribeBounty.findMany({
      where: { bountyId: parsed.data.listingId, isArchived: false },
      select: {
        bountyId: true,
        userId: true,
      },
    });

    const headerList = await headers();
    const session = await getUserSession(headerList);
    if (session.error === 'User is blocked') {
      return NextResponse.json(
        { error: session.error },
        { status: session.status },
      );
    }
    const userId = session.data?.userId ?? null;
    const response = result.map((bookmark) => ({
      ...bookmark,
      userId:
        userId && bookmark.userId && bookmark.userId === userId
          ? bookmark.userId
          : '',
    }));

    logger.info(
      `Fetched bookmark status for listing ID: ${parsed.data.listingId}`,
    );
    return NextResponse.json(response, { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(internalErrorBody(error), { status: 500 });
  }
}
