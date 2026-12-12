import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import type { ComponentType } from 'react';

import { useAuth } from '@/features/auth/use-auth';
import GoHome from '@/components/icons/GoHome';
import IoSearchOutline from '@/components/icons/IoSearchOutline';
import IoWalletOutline from '@/components/icons/IoWalletOutline';
import { Button } from '@/components/ui/button';
import { cn } from '@/utils/cn';

interface BottomBarUserProps {
  readonly onWalletOpen: () => void;
}

interface Props {
  readonly onSearchOpen: () => void;
  readonly onWalletOpen: () => void;
  readonly onLoginOpen: () => void;
}

export function BottomBar({ onSearchOpen, onWalletOpen, onLoginOpen }: Props) {
  const router = useRouter();
  const { authenticated, ready } = useAuth();
  const [UserCluster, setUserCluster] =
    useState<ComponentType<BottomBarUserProps> | null>(null);

  useEffect(() => {
    if (!authenticated || UserCluster) {
      return;
    }
    let cancelled = false;
    void import('./BottomBarUser').then((mod) => {
      if (!cancelled) {
        setUserCluster(() => mod.BottomBarUser);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [authenticated, UserCluster]);

  const setColor = (href: string, routerPath: string): string => {
    return routerPath === href || routerPath === `/earn${href}`
      ? 'text-brand-purple'
      : 'text-slate-500';
  };

  const iconStyle = {
    width: '1.7rem',
    height: '1.7rem',
    strokeWidth: '1.5',
  };

  const linkStyle = {
    WebkitTapHighlightColor: 'transparent',
  } as React.CSSProperties;

  if (router.asPath.startsWith('/earn/new/')) {
    return null;
  }

  return (
    <div
      className={cn(
        'flex w-full justify-between border-t border-slate-200 bg-white px-4 py-2',
        'lg:hidden',
      )}
    >
      <Button
        variant="ghost"
        className={cn(
          setColor('/earn', router.asPath),
          'w-12 hover:bg-transparent active:bg-transparent',
        )}
        asChild
      >
        <Link href="/earn" style={linkStyle}>
          <GoHome
            style={{
              width: '1.7rem',
              height: '1.7rem',
              strokeWidth: 0.2,
            }}
          />
        </Link>
      </Button>

      <Button
        variant="ghost"
        onClick={onSearchOpen}
        style={linkStyle}
        className={cn(
          setColor('/earn/search', router.pathname),
          'w-12 hover:bg-transparent active:bg-transparent',
        )}
      >
        <IoSearchOutline
          style={{
            width: '1.6rem',
            height: '1.6rem',
            strokeWidth: 1.5,
          }}
        />
      </Button>

      {authenticated && UserCluster ? (
        <UserCluster onWalletOpen={onWalletOpen} />
      ) : !authenticated && ready ? (
        <>
          <Button
            variant="ghost"
            className="relative m-0 w-12 p-0 hover:bg-transparent active:bg-transparent"
            onClick={onLoginOpen}
          >
            <IoWalletOutline style={iconStyle} className="text-slate-500" />
            <span className="bg-brand-purple/95 absolute top-px -right-0.5 block rounded-md px-1 py-px text-[10px] font-semibold tracking-tight text-white">
              $0
            </span>
          </Button>
          <Button
            variant="ghost"
            className="w-12 hover:bg-transparent active:bg-transparent"
            onClick={onLoginOpen}
          >
            <span className="size-7 rounded-full bg-slate-200" />
          </Button>
        </>
      ) : null}
    </div>
  );
}
