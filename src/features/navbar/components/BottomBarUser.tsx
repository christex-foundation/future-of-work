// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/router';

import IoWalletOutline from '@/components/icons/IoWalletOutline';
import { Button } from '@/components/ui/button';
import { EarnAvatar } from '@/features/talent/components/EarnAvatar';
import { tokenAssetsQuery } from '@/features/wallet/queries/fetch-assets';
import { useUser } from '@/store/user';
import { cn } from '@/utils/cn';
import { formatNumberWithSuffix } from '@/utils/formatNumberWithSuffix';

interface BottomBarUserProps {
  readonly onWalletOpen: () => void;
}

const iconStyle = {
  width: '1.7rem',
  height: '1.7rem',
  strokeWidth: '1.5',
};

const linkStyle = {
  WebkitTapHighlightColor: 'transparent',
} as const;

export function BottomBarUser({ onWalletOpen }: BottomBarUserProps) {
  const { user } = useUser();
  const router = useRouter();
  const { data: tokens } = useQuery(tokenAssetsQuery);
  const walletBalance = tokens?.reduce((acc, token) => {
    return acc + (token.usdValue || 0);
  }, 0);

  const profileActive =
    router.asPath === `/earn/t/${user?.username}/` ||
    router.asPath === `/t/${user?.username}/`;

  return (
    <>
      {user?.isTalentFilled ? (
        <Button
          variant="ghost"
          className="relative m-0 w-12 p-0 hover:bg-transparent active:bg-transparent"
          onClick={onWalletOpen}
        >
          <IoWalletOutline style={iconStyle} className="text-slate-500" />
          <span
            className={cn(
              'absolute top-px -right-0.5 block rounded-md px-1 py-px text-[10px] font-semibold tracking-tight text-white',
              user.isPro ? 'bg-zinc-700' : 'bg-brand-purple/95',
            )}
          >
            ${formatNumberWithSuffix(walletBalance || 0, 1, false)}
          </span>
        </Button>
      ) : null}
      <Button
        variant="ghost"
        className={cn(
          profileActive
            ? user?.isPro
              ? 'text-zinc-800'
              : 'text-brand-purple'
            : 'text-slate-500',
          'w-12 hover:bg-transparent active:bg-transparent',
        )}
        asChild
      >
        <Link
          href={`/earn/t/${user?.username}`}
          style={{
            ...linkStyle,
            pointerEvents: user ? 'auto' : 'none',
          }}
        >
          <EarnAvatar className="size-7" id={user?.id} avatar={user?.photo} />
        </Link>
      </Button>
    </>
  );
}
