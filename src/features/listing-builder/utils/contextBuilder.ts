// used for api route, dont add use client here.
import logger from '@/lib/server/log';
import { prisma } from '@/prisma';
import { type UserModel } from '@/prisma/models/User';

import { type ListingWithSponsor } from '@/features/auth/utils/checkListingSponsorAuth';

type UserWithMembership = UserModel & {
  people?: { type?: string | null } | null;
};

const fetchUser = async (userId: string): Promise<UserWithMembership> => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      people: {
        select: {
          type: true,
        },
      },
    },
  });

  if (!user) {
    throw new Error(`User not found: ${userId}`);
  }

  return user;
};

interface ListingContextParams {
  listing: ListingWithSponsor;
  userId: string;
}
export const buildListingContext = async ({
  listing,
  userId,
}: ListingContextParams) => {
  try {
    const sponsor = listing.sponsor;
    const user = await fetchUser(userId);
    logger.debug(`Context built successfully for listing`, {
      sponsorDetails: {
        isVerified: sponsor.isVerified,
        isCaution: sponsor.isCaution,
        hasChapter: !!sponsor.chapter,
      },
      userRole: user.role,
    });
    return { sponsor, user };
  } catch (error) {
    logger.error(`Error building listing context`, {
      error,
    });
    throw error;
  }
};
