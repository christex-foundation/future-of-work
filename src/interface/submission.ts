import type { SubmissionLabels, SubmissionStatus } from '@/prisma/enums';

import type {
  Listing,
  ProjectApplicationAi,
  Rewards,
} from '@/features/listings/types';

import type { User } from './user';

interface SubmissionWithUser {
  id: string;
  status: SubmissionStatus;
  link?: string | undefined;
  tweet?: string | undefined;
  otherInfo?: string | undefined;
  eligibilityAnswers?: any | undefined;
  userId: string;
  agentId?: string | null | undefined;
  listingId: string;
  isWinner: boolean;
  winnerPosition?: keyof Rewards | undefined;
  isPaid: boolean;
  paymentDetails?: Array<{
    txId: string;
    amount: number;
    tranche: number;
    recordedBy?: string;
    recordedAt?: string;
    correction?: {
      recordedBy: string;
      recordedAt: string;
      previousTxId: string;
      previousAmount: number;
    };
  }>;
  rewardInUSD: number;
  isActive: boolean;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
  like?: any | undefined;
  user: User;
  listing?: Listing | undefined;
  ask?: number | undefined;
  telegram?: string | null | undefined;
  label: SubmissionLabels;
  notes?: string | undefined;
  totalEarnings?: number | undefined;
  ai?: ProjectApplicationAi | undefined;
}

export type { SubmissionWithUser };
