import type { Skills } from '@/interface/skills';
import type { SponsorType } from '@/interface/sponsor';
import type { User } from '@/interface/user';
import type { BountyType, status, SubmissionLabels } from '@/prisma/enums';

import type { ListingContext } from '../hooks/useListings';

export interface Listing {
  id?: string | undefined;
  title?: string | undefined;
  slug?: string | undefined;
  description?: string | undefined;
  requirements?: string | undefined;
  applicationLink?: string | undefined;
  skills?: Skills | undefined;
  deadline?: string | undefined;
  commitmentDate?: string | undefined;
  eligibility?: Eligibility[] | undefined;
  status?: status | undefined;
  isActive?: boolean | undefined;
  isArchived?: boolean | undefined;
  isPublished?: boolean | undefined;
  isFeatured?: boolean | undefined;
  token?: string | undefined;
  rewardAmount?: number | undefined;
  rewards?: Rewards | undefined;
  maxBonusSpots?: number | undefined;
  sponsorId?: string | undefined;
  sponsor?: SponsorType | undefined;
  pocSocials?: string | undefined;
  pocId?: string | undefined;
  poc?: User | undefined;
  source?: string | undefined;
  type?: BountyType | undefined;
  applicationType?: 'fixed' | undefined;
  totalWinnersSelected?: number | undefined;
  region?: string | undefined;
  totalPaymentsMade?: number | undefined;
  isWinnersAnnounced?: boolean | undefined;
  templateId?: string | undefined;
  publishedAt?: string | undefined;
  isPrivate?: boolean | undefined;
  isPro?: boolean | undefined;
  agentAccess?: 'HUMAN_ONLY' | 'AGENT_ALLOWED' | 'AGENT_ONLY' | undefined;
  compensationType?: 'fixed' | 'range' | 'variable' | undefined;
  minRewardAsk?: number | undefined;
  maxRewardAsk?: number | undefined;
  winnersAnnouncedAt?: string | undefined;
  _count?: {
    Comments?: number | undefined;
    Submission?: number | undefined;
  };
  isFndnPaying?: boolean | undefined;
  usdValue?: number | undefined;
  referredBy?: string | undefined;
  ai?: ProjectAi | BountiesAi | undefined;
}

export interface ListingWithSubmissions extends Listing {
  _count?: {
    Submission?: number | undefined;
    Comments?: number | undefined;
  };
  submissionCount?: number | undefined;
}

interface Eligibility {
  order: number;
  question: string;
  type?: 'text' | 'link' | undefined;
  optional?: boolean | undefined;
  isLink?: boolean | undefined;
}

export interface References {
  order: number;
  link?: string | undefined;
  title?: string | undefined;
}

export interface Rewards {
  [rank: number]: number;
}

export interface ListingTabsProps {
  type: ListingContext;
  potentialSession?: boolean | undefined;
  region?: string | undefined;
  sponsor?: string | undefined;
  skill?: string | undefined;
  category?: string | undefined;
  defaultTab?: 'bounties' | 'projects' | undefined;
}

type ProjectContextQuestionsType = {
  type: 'pow' | 'qualitative' | 'yesno' | 'contact';
  question: string;
  order: number;
}[];

type ProjectContextSummary = {
  projectSummary: string;
  skills: string;
  responsibilities: string;
  experience: string;
  companyInfo: string;
};

interface ProjectAi {
  context?: {
    summary?: ProjectContextSummary | undefined;
    questionTypes?: ProjectContextQuestionsType | undefined;
  };
}

type ProjectApplicationEvaluation = {
  predictedLabel?: SubmissionLabels | undefined;
  shortNote?: string | undefined;
  scores?: Scores | undefined;
};

export interface ProjectApplicationAi {
  review?: ProjectApplicationEvaluation | undefined;
  commited?: boolean | undefined;
}

type Scores = {
  skills: number;
  experience: number;
  application: number;
};
export interface BountySubmissionAi {
  analytics?: TwitterAnalytics | undefined;
  invalidTwitterLink?: boolean | undefined;
  evaluation?: BountySubmissionEvaluation | undefined;
  commited?: boolean | undefined;
}

type BountySubmissionEvaluation = {
  finalLabel?: SubmissionLabels | undefined;
  notes?: string | undefined;
  criteriaScore?: number | undefined;
  qualityScore?: number | undefined;
  totalScore?: number | undefined;
};

type TwitterAnalytics = {
  totalViews: number;
  totalLikes: number;
  totalRetweets: number;
  totalReplies: number;
  totalBookmarks: number;
  lastSynced: string;
};
export interface BountiesAi {
  analytics?: TwitterAnalytics | undefined;
  invalidTwitterLinkCount?: number | undefined;
  context?: {
    criterias?: JudgingCriterias['criterias'] | undefined;
    checks?: Checks | undefined;
    summary?: string | undefined;
    category?: Category | undefined;
  };
  evaluationCompleted?: boolean | undefined;
}

type Category = 'tweet' | 'feedback' | 'blog' | 'other';
type Checks = {
  tweets_shouldTag: string[];
  language?: string | null | undefined;
  template?: string | null | undefined;
  tweets_minimum?: number | null | undefined;
  tweets_maximum?: number | null | undefined;
};
type JudgingCriterias = {
  criterias: {
    criterion: string;
    weightage: number;
  }[];
};
