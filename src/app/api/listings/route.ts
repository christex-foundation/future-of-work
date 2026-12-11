import { headers } from 'next/headers';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';

import { withServerTiming } from '@/lib/server-timing';
import { attachCommentCounts } from '@/lib/server/data/comment-counts';
import logger from '@/lib/server/log';
import { PUBLIC_ROUTES } from '@/lib/server/public-routes';
import { prisma } from '@/prisma';
import type { JsonValue } from '@/prisma/internal/prismaNamespace';
import { PrismaClientKnownRequestError } from '@/prisma/internal/prismaNamespace';

import { getUserSession } from '@/features/auth/utils/getUserSession';
import {
  listingSelect,
  QueryParamsSchema,
} from '@/features/listings/constants/schema';
import { buildListingQuery } from '@/features/listings/utils/query-builder';
import { reorderFeaturedOngoing } from '@/features/listings/utils/reorderFeaturedOngoing';

const LISTINGS_PATH = '/api/listings';
if (!PUBLIC_ROUTES.has(LISTINGS_PATH)) {
  throw new Error(`${LISTINGS_PATH} must stay on the public-route list`);
}

async function getListings(request: NextRequest): Promise<NextResponse> {
  try {
    const requestHeaders = await headers();

    const session = await getUserSession(requestHeaders);
    if (session.error === 'User is blocked') {
      return NextResponse.json(
        { error: session.error },
        { status: session.status },
      );
    }

    const { searchParams } = new URL(request.url);
    const queryParams = Object.fromEntries(searchParams.entries());

    const validationResult = QueryParamsSchema.safeParse(queryParams);
    if (!validationResult.success) {
      return NextResponse.json(
        { errors: validationResult.error.flatten() },
        { status: 400 },
      );
    }
    const queryData = validationResult.data;

    let user: {
      id: string;
      isTalentFilled: boolean;
      location: string | null;
      skills: JsonValue;
    } | null = null;

    const userId = session.data?.userId;

    if (userId) {
      user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          isTalentFilled: true,
          location: true,
          skills: true,
        },
      });
    }

    if (queryData.context === 'bookmarks' && !user?.id) {
      return NextResponse.json([]);
    }

    // build optimized query
    const { where, orderBy, take } = await buildListingQuery(queryData, user);

    const listings = await prisma.bounties.findMany({
      where,
      orderBy,
      take,
      select: {
        ...listingSelect,
        ...(queryData.category === 'For You' && user?.id
          ? {
              SubscribeBounty: {
                where: { userId: user.id },
                select: { userId: true },
              },
            }
          : {}),
      },
    });

    const reorderedListings = reorderFeaturedOngoing(
      await attachCommentCounts(listings),
    );

    const isBookmarksContext = queryData.context === 'bookmarks';
    const headersInit = isBookmarksContext
      ? {
          'Cache-Control': 'private, no-store',
          Vary: 'Cookie',
        }
      : {
          'Cache-Control': 'private, max-age=300, stale-while-revalidate=600',
          Vary: 'Cookie',
        };

    return NextResponse.json(reorderedListings, {
      headers: headersInit,
    });
  } catch (error) {
    logger.error('Error in API handler:', error);

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { message: 'Invalid query parameters', errors: error.flatten() },
        { status: 400 },
      );
    }

    if (error instanceof PrismaClientKnownRequestError) {
      logger.error('Prisma error:', error.code, error.message);
      return NextResponse.json({ message: 'Database error' }, { status: 500 });
    }

    return NextResponse.json(
      { message: 'Internal Server Error' },
      { status: 500 },
    );
  }
}

export async function GET(request: NextRequest): Promise<Response> {
  return withServerTiming(getListings)(request);
}
