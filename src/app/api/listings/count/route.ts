import { headers } from 'next/headers';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';

import { withPersonalCache } from '@/lib/cache-control';
import logger from '@/lib/server/log';
import { PUBLIC_ROUTES } from '@/lib/server/public-routes';
import { prisma } from '@/prisma';
import type { JsonValue } from '@/prisma/internal/prismaNamespace';
import { PrismaClientKnownRequestError } from '@/prisma/internal/prismaNamespace';

import { getUserSession } from '@/features/auth/utils/getUserSession';
import {
  ListingCategorySchema,
  QueryParamsSchema,
} from '@/features/listings/constants/schema';
import { buildListingQuery } from '@/features/listings/utils/query-builder';

const CountQueryParamsSchema = QueryParamsSchema.omit({ category: true });

const LISTINGS_COUNT_PATH = '/api/listings/count';
if (!PUBLIC_ROUTES.has(LISTINGS_COUNT_PATH)) {
  throw new Error(`${LISTINGS_COUNT_PATH} must stay on the public-route list`);
}

async function getListingsCount(request: NextRequest): Promise<NextResponse> {
  const requestHeaders = await headers();

  try {
    const session = await getUserSession(requestHeaders);
    if (session.error === 'User is blocked') {
      return NextResponse.json(
        { error: session.error },
        { status: session.status },
      );
    }

    const { searchParams } = new URL(request.url);
    const queryParams = Object.fromEntries(searchParams.entries());

    const validationResult = CountQueryParamsSchema.safeParse(queryParams);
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

    if (session.data?.userId) {
      user = await prisma.user.findUnique({
        where: { id: session.data.userId },
        select: {
          id: true,
          isTalentFilled: true,
          location: true,
          skills: true,
        },
      });
    }

    const categories = ListingCategorySchema._def.innerType.options;

    if (queryData.context === 'bookmarks' && !user?.id) {
      const emptyCategoryCounts: Record<string, number> = {};
      categories.forEach((category) => {
        emptyCategoryCounts[category] = 0;
      });

      return NextResponse.json(emptyCategoryCounts, {
        headers: {
          Vary: 'Cookie',
        },
      });
    }

    const counts = await Promise.all(
      categories.map(async (category) => {
        try {
          const { where } = await buildListingQuery(
            { ...queryData, category },
            user,
          );
          const count = await prisma.bounties.count({ where });
          return { category, count };
        } catch (error) {
          logger.error(`Error counting category ${category}:`, error);
          return { category, count: 0 };
        }
      }),
    );

    const categoryCounts: Record<string, number> = {};
    counts.forEach(({ category, count }) => {
      categoryCounts[category] = count;
    });

    return NextResponse.json(categoryCounts, {
      headers: {
        Vary: 'Cookie',
      },
    });
  } catch (error) {
    logger.error('Error in count API handler:', error);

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
  return withPersonalCache(getListingsCount)(request);
}
