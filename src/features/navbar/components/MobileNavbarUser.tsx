// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { Gift } from 'lucide-react';
import posthog from '@/lib/analytics';

import { Button } from '@/components/ui/button';
import { CreditIcon } from '@/features/credits/icon/credit';
import { useCreditBalance } from '@/store/credit';
import { useUser } from '@/store/user';
import { cn } from '@/utils/cn';

interface MobileNavbarUserProps {
  readonly onCreditOpen: () => void;
  readonly onReferralOpen: () => void;
}

export function MobileNavbarUser({
  onCreditOpen,
  onReferralOpen,
}: MobileNavbarUserProps) {
  const { user } = useUser();
  const { creditBalance } = useCreditBalance();

  const openCreditDrawer = (): void => {
    posthog.capture('open_credits');
    onCreditOpen();
  };

  if (!user?.isTalentFilled) {
    return null;
  }

  return (
    <div className="flex items-center gap-1">
      <Button
        variant="ghost"
        size="sm"
        className={cn(
          'rounded-full text-xs font-semibold',
          user.isPro
            ? 'bg-[#221A14]/8 text-[#221A14] hover:bg-[#221A14]/12 hover:text-[#221A14]'
            : 'bg-[#8FA37E]/18 text-[#2C3A2E] hover:bg-[#8FA37E]/28 hover:text-[#2C3A2E]',
        )}
        onClick={onReferralOpen}
      >
        <Gift />
        <span>Free Credits</span>
      </Button>
      <div className="relative">
        <div
          className="flex cursor-pointer items-center gap-1 rounded-md px-2 py-1.5 text-[#5C5147] transition-all duration-100 hover:bg-[#221A14]/5 hover:text-[#221A14] md:gap-2"
          onClick={openCreditDrawer}
        >
          <CreditIcon
            className={cn(
              'size-4.5',
              user.isPro ? 'text-[#221A14]' : 'text-[#C4502E]',
            )}
          />
          <p className="text-sm font-medium">{creditBalance}</p>
        </div>
      </div>
    </div>
  );
}
