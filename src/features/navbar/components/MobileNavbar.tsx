import { Menu } from 'lucide-react';
import Link from 'next/link';
import posthog from '@/lib/analytics';
import { useEffect, useState } from 'react';
import type { ComponentType } from 'react';

import { useAuth } from '@/features/auth/use-auth';
import { Button } from '@/components/ui/button';
import { LocalImage } from '@/components/ui/local-image';
import { useDisclosure } from '@/hooks/use-disclosure';

interface MobileDrawerProps {
  readonly isDrawerOpen: boolean;
  readonly onDrawerClose: () => void;
  readonly onLoginOpen: () => void;
}

interface MobileNavbarUserProps {
  readonly onCreditOpen: () => void;
  readonly onReferralOpen: () => void;
}

interface Props {
  readonly onLoginOpen: () => void;
  readonly onCreditOpen: () => void;
  readonly onReferralOpen: () => void;
}

export const MobileNavbar = ({
  onLoginOpen,
  onCreditOpen,
  onReferralOpen,
}: Props) => {
  const {
    isOpen: isDrawerOpen,
    onOpen: onDrawerOpen,
    onClose: onDrawerClose,
  } = useDisclosure();

  const { authenticated } = useAuth();
  const [DrawerView, setDrawerView] =
    useState<ComponentType<MobileDrawerProps> | null>(null);
  const [UserCluster, setUserCluster] =
    useState<ComponentType<MobileNavbarUserProps> | null>(null);

  useEffect(() => {
    if (!isDrawerOpen || DrawerView) {
      return;
    }
    let cancelled = false;
    void import('./MobileDrawer').then((mod) => {
      if (!cancelled) {
        setDrawerView(() => mod.MobileDrawer);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isDrawerOpen, DrawerView]);

  useEffect(() => {
    if (!authenticated || UserCluster) {
      return;
    }
    let cancelled = false;
    void import('./MobileNavbarUser').then((mod) => {
      if (!cancelled) {
        setUserCluster(() => mod.MobileNavbarUser);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [authenticated, UserCluster]);

  const openDrawer = (): void => {
    onDrawerOpen();
    posthog.capture('open_mobile nav');
  };

  return (
    <div className="sticky top-0 z-50">
      <div className="flex min-h-12 items-center justify-between border-b border-[#221A14]/10 bg-[#FBF7EF]/90 px-1 py-1 backdrop-blur-md lg:hidden">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={openDrawer}
            className="ml-1 rounded p-1 text-[#5C5147] hover:bg-[#221A14]/5"
            aria-label="Open menu"
            aria-expanded={isDrawerOpen}
          >
            <Menu className="size-5" />
          </button>
          <Link
            href="/earn"
            className="flex items-center hover:no-underline"
            onClick={() => {
              posthog.capture('homepage logo click_universal');
            }}
          >
            <LocalImage
              className="h-[1.5rem] cursor-pointer object-contain"
              alt="Future of Work"
              src="/fow-favicon.svg"
              loading="eager"
            />
          </Link>
        </div>

        {DrawerView ? (
          <DrawerView
            isDrawerOpen={isDrawerOpen}
            onDrawerClose={onDrawerClose}
            onLoginOpen={onLoginOpen}
          />
        ) : null}

        <div className="flex items-center gap-1">
          {authenticated && UserCluster ? (
            <UserCluster
              onCreditOpen={onCreditOpen}
              onReferralOpen={onReferralOpen}
            />
          ) : null}
        </div>
        {!authenticated && (
          <Button
            variant="ghost"
            className="ph-no-capture mr-2 text-base font-medium text-[#221A14] hover:bg-[#221A14]/5 hover:text-[#221A14]"
            onClick={() => {
              posthog.capture('login_navbar');
              onLoginOpen();
            }}
          >
            Login
          </Button>
        )}
      </div>
    </div>
  );
};
