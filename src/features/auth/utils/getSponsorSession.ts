import type { ReadonlyHeaders } from 'next/dist/server/web/spec-extension/adapters/headers';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

import { PERSONAL_CACHE_CONTROL } from '@/lib/cache-control';
import logger from '@/lib/server/log';
import { prisma } from '@/prisma';

import { getPrivyToken } from './getPrivyToken';
import { resolveSponsorAccess } from './resolve-sponsor-access';

type SessionResponse = {
  status: number;
  error: string | null;
  data: {
    userId: string;
    userSponsorId: string;
    role: string;
  } | null;
};

export async function getSponsorSession(
  headers: ReadonlyHeaders,
): Promise<SessionResponse> {
  try {
    const authHeader = headers.get('authorization');
    const cookieHeader = headers.get('cookie');

    const req = {
      headers: {
        authorization: authHeader,
        cookie: cookieHeader,
      },
      cookies: Object.fromEntries(
        (await cookies()).getAll().map((c) => [c.name, c.value]),
      ),
    };

    const privyDid = await getPrivyToken(req as any);

    if (!privyDid) {
      logger.error('Unauthorized, Privy Did not found');
      return {
        status: 401,
        error: 'Unauthorized',
        data: null,
      };
    }

    logger.debug(`Fetching user with privyDid: ${privyDid}`);
    const user = await prisma.user.findUnique({
      where: { privyDid },
      select: {
        currentSponsorId: true,
        role: true,
        id: true,
        isBlocked: true,
      },
    });
    logger.info(`User with privyDid: ${privyDid} found`, {
      privyDid,
      ...user,
    });

    const access = await resolveSponsorAccess(user);
    if (!access.ok) {
      if (access.reason === 'blocked') {
        logger.warn(`Blocked sponsor user attempted access: ${user?.id}`);
        return {
          status: 403,
          error: 'User is blocked',
          data: null,
        };
      }
      logger.warn('User does not have a current sponsor or is unauthorized');
      return {
        status: 403,
        error: 'User does not have a current sponsor.',
        data: null,
      };
    }

    return {
      status: 200,
      error: null,
      data: {
        userId: access.userId,
        userSponsorId: access.userSponsorId,
        role: access.role,
      },
    };
  } catch (error) {
    logger.error('Error verifying user sponsor:', error);
    return {
      status: 500,
      error: 'Internal Server Error',
      data: null,
    };
  }
}

// Helper function to handle session validation in app router routes
export async function validateSession(
  headers: ReadonlyHeaders,
): Promise<
  { session: NonNullable<SessionResponse['data']> } | { error: NextResponse }
> {
  const session = await getSponsorSession(headers);

  if (session.error || !session.data) {
    return {
      error: NextResponse.json(
        { error: session.error },
        {
          status: session.status,
          headers: { 'Cache-Control': PERSONAL_CACHE_CONTROL },
        },
      ),
    };
  }

  return { session: session.data };
}
