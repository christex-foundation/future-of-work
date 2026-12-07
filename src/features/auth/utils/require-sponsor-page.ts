// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type {
  GetServerSideProps,
  GetServerSidePropsContext,
  GetServerSidePropsResult,
} from 'next';

import logger from '@/lib/server/log';
import { prisma } from '@/prisma';

import { getPrivyToken } from './getPrivyToken';

const SIGN_IN = '/earn/signin';

type Denied = GetServerSidePropsResult<Record<string, never>>;

/**
 * Server session plus UserSponsors membership for Pages Router dashboard routes.
 * Unauthenticated callers redirect to sign-in before any page HTML is rendered.
 */
export async function sponsorPageGuard(
  context: GetServerSidePropsContext,
): Promise<Denied | null> {
  const privyDid = await getPrivyToken(context.req);
  if (!privyDid) {
    return {
      redirect: { destination: SIGN_IN, permanent: false },
    };
  }

  const user = await prisma.user.findUnique({
    where: { privyDid },
    select: {
      id: true,
      role: true,
      isBlocked: true,
      currentSponsorId: true,
    },
  });

  if (!user || user.isBlocked || !user.currentSponsorId) {
    context.res.statusCode = 403;
    return { notFound: true };
  }

  if (user.role !== 'GOD') {
    const membership = await prisma.userSponsors.findUnique({
      where: {
        userId_sponsorId: {
          userId: user.id,
          sponsorId: user.currentSponsorId,
        },
      },
      select: { userId: true },
    });
    if (!membership) {
      logger.warn(`Sponsor page denied, no membership: ${user.id}`);
      context.res.statusCode = 403;
      return { notFound: true };
    }
  }

  return null;
}

export function withSponsorGssp<TProps extends Record<string, unknown>>(
  inner?: (
    context: GetServerSidePropsContext,
  ) => Promise<GetServerSidePropsResult<TProps>>,
): GetServerSideProps<TProps> {
  return async (context): Promise<GetServerSidePropsResult<TProps>> => {
    const denied = await sponsorPageGuard(context);
    if (denied) return denied as GetServerSidePropsResult<TProps>;
    if (inner) return inner(context);
    return { props: {} as TProps };
  };
}
