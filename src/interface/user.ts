import type { SponsorType } from '@/interface/sponsor';
import type { UserSponsor } from '@/interface/userSponsor';
import type { EmailSettingsModel } from '@/prisma/models/EmailSettings';
import { type UserGetPayload, type UserSelect } from '@/prisma/models/User';

import type { PoW } from './pow';
import type { SubmissionWithUser } from './submission';

interface User {
  id?: string;
  walletAddress?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  username?: string;
  isVerified?: boolean;
  createdAt?: string;
  updatedAt?: string;
  role?: string;
  talent?: boolean;
  sponsor?: boolean;
  isTalentFilled?: boolean;
  bio?: string;
  location?: string;
  locationUpdatedAt?: string | Date | null;
  photo?: string;
  experience?: string;
  cryptoExperience?: string;
  currentEmployer?: string;
  community?: string;
  interests?: string;
  skills?: string;
  subSkills?: string;
  workPrefernce?: string;
  discord?: string;
  twitter?: string;
  github?: string;
  linkedin?: string;
  website?: string;
  telegram?: string;
  currentSponsorId?: string;
  currentSponsor?: SponsorType;
  UserSponsors?: UserSponsor[];
  PoW?: PoW[];
  private?: boolean;
  Submission?: SubmissionWithUser[];
  featureModalShown?: boolean;
  surveysShown?: Record<string, boolean>;
  stRecommended?: boolean;
  acceptedTOS?: boolean;
  emailSettings?: EmailSettingsModel[];
  isBlocked?: boolean;
  referralCode?: string;
  referredById?: string | null;
  isPro?: boolean;
  isAgent?: boolean;
}

type PrismaUser = UserGetPayload<{
  select: Record<keyof UserSelect, true>;
}>;

export type { PrismaUser as PrismaUserWithoutKYC, User };
