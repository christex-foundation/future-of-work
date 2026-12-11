interface SponsorType {
  id?: string | undefined;
  slug: string;
  name: string;
  logo?: string | undefined;
  url?: string | undefined;
  industry?: string | undefined;
  twitter?: string | undefined;
  bio?: string | undefined;
  entityName?: string | undefined;
  isVerified?: boolean | undefined;
  isCaution?: boolean | undefined;
  verificationInfo?: {
    superteamLead: string;
    fundingSource: string;
    telegram: string;
    commitToDeadline: string;
  };
}
export type { SponsorType };
