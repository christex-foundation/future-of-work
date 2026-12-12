// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { useQuery } from '@tanstack/react-query';
import { Gift } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import posthog from '@/lib/analytics';

import IoWalletOutline from '@/components/icons/IoWalletOutline';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { CreditIcon } from '@/features/credits/icon/credit';
import { tokenAssetsQuery } from '@/features/wallet/queries/fetch-assets';
import { useCreditBalance } from '@/store/credit';
import { useUser } from '@/store/user';
import { cn } from '@/utils/cn';
import { formatNumberWithSuffix } from '@/utils/formatNumberWithSuffix';

import { UserMenu } from './UserMenu';

interface DesktopNavbarUserProps {
  readonly onWalletOpen: () => void;
  readonly onCreditOpen: () => void;
  readonly onReferralOpen: () => void;
}

export function DesktopNavbarUser({
  onWalletOpen,
  onCreditOpen,
  onReferralOpen,
}: DesktopNavbarUserProps) {
  const router = useRouter();
  const { user } = useUser();
  const { creditBalance } = useCreditBalance();
  const { data: tokens } = useQuery(tokenAssetsQuery);
  const walletBalance = tokens?.reduce((acc, token) => {
    return acc + (token.usdValue || 0);
  }, 0);
  const isDashboardRoute = router.pathname.startsWith('/earn/dashboard');
  const isPro = user?.isPro;

  const openCreditDrawer = (): void => {
    posthog.capture('open_credits');
    onCreditOpen();
  };

  if (!user) {
    return (
      <div className="flex items-center gap-2">
        <Skeleton className="size-7 rounded-full" />
        <Skeleton className="mr-4 h-3 w-20" />
      </div>
    );
  }

  return (
    <div className="ph-no-capture flex items-center gap-2">
      {user.currentSponsorId && !isDashboardRoute && (
        <Button
          variant="ghost"
          size="sm"
          className="rounded-full text-[13px] font-medium text-[#221A14] hover:bg-[#221A14]/5 hover:text-[#221A14]"
          onClick={() => {
            posthog.capture('sponsor dashboard_navbar');
          }}
          asChild
        >
          <Link href="/earn/dashboard/listings">
            <span>Dashboard</span>
            <div className="size-1.5 rounded-full bg-[#C4502E]" />
          </Link>
        </Button>
      )}

      {!user.currentSponsorId && user.isTalentFilled && (
        <Button
          variant="ghost"
          size="sm"
          className={cn(
            'rounded-full border border-[#8FA37E]/45 bg-[#8FA37E]/15 text-[13px] font-medium text-[#2C3A2E] hover:bg-[#8FA37E]/25 hover:text-[#2C3A2E]',
            isPro &&
              'border-[#221A14]/15 bg-[#221A14]/5 text-[#221A14] hover:bg-[#221A14]/10',
          )}
          onClick={onReferralOpen}
        >
          <Gift />
          <span>Get Free Credits</span>
        </Button>
      )}

      {user.isTalentFilled && (
        <div className="flex items-center gap-1.5">
          <div
            className="flex cursor-pointer items-center gap-1.5 rounded-full px-2 py-2 text-[#5C5147] transition-all duration-150 hover:bg-[#221A14]/5 hover:text-[#221A14]"
            onClick={openCreditDrawer}
          >
            <CreditIcon
              className={cn(
                'size-4',
                isPro ? 'text-[#221A14]' : 'text-[#C4502E]',
              )}
            />
            <p className="text-sm font-bold text-[#221A14]">{creditBalance}</p>
          </div>
          <div className="relative">
            <div
              className="flex cursor-pointer items-center gap-2 rounded-full px-2 py-1.5 text-[#5C5147] transition-all duration-150 hover:bg-[#221A14]/5 hover:text-[#221A14]"
              onClick={onWalletOpen}
            >
              <IoWalletOutline
                className={cn(
                  'size-6',
                  isPro ? 'text-[#221A14]' : 'text-[#2C3A2E]',
                )}
              />
              <span
                className={cn(
                  'font-secondary absolute top-px -right-1.5 block rounded-md px-1 py-px text-[10px] font-bold tracking-tight text-[#FBF7EF]',
                  isPro ? 'bg-[#221A14]' : 'bg-[#2C3A2E]',
                )}
              >
                ${formatNumberWithSuffix(walletBalance || 0, 1, false)}
              </span>
            </div>
          </div>
        </div>
      )}
      <UserMenu />
    </div>
  );
}
