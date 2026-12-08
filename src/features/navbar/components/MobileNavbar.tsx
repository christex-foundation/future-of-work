import { Gift, Menu } from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import posthog from '@/lib/analytics';

import { useAuth } from '@/features/auth/use-auth';
import { Button } from '@/components/ui/button';
import { LocalImage } from '@/components/ui/local-image';
import { useDisclosure } from '@/hooks/use-disclosure';
import { useCreditBalance } from '@/store/credit';
import { useUser } from '@/store/user';
import { cn } from '@/utils/cn';

import { CreditIcon } from '@/features/credits/icon/credit';

interface Props {
  onLoginOpen: () => void;
  onCreditOpen: () => void;
  onReferralOpen: () => void;
}

// const AnnouncementBar = dynamic(() =>
//   import('@/features/navbar').then((mod) => mod.AnnouncementBar),
// );

const MobileDrawer = dynamic(
  () => import('./MobileDrawer').then((mod) => mod.MobileDrawer),
  {
    ssr: false,
  },
);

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

  const { authenticated, ready } = useAuth();

  const { user } = useUser();
  const { creditBalance } = useCreditBalance();

  const openCreditDrawer = () => {
    posthog.capture('open_credits');
    onCreditOpen();
  };

  const openDrawer = () => {
    onDrawerOpen();
    posthog.capture('open_mobile nav');
  };

  return (
    <>
      {/* {router.pathname === '/' && <AnnouncementBar />} */}
      <div className="sticky top-0 z-50">
        <div className="flex min-h-12 items-center justify-between border-b border-[#221A14]/10 bg-[#FBF7EF]/90 px-1 py-1 backdrop-blur-md lg:hidden">
          <div className="flex items-center gap-3">
            <div onClick={openDrawer} className="ml-1 cursor-pointer">
              <Menu className="size-5 text-[#5C5147]" />
            </div>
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

          <MobileDrawer
            isDrawerOpen={isDrawerOpen}
            onDrawerClose={onDrawerClose}
            onLoginOpen={onLoginOpen}
          />

          <div className="flex items-center gap-1">
            {ready && authenticated && user?.isTalentFilled && (
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  className={cn(
                    'rounded-full text-xs font-semibold',
                    user?.isPro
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
                        user?.isPro ? 'text-[#221A14]' : 'text-[#C4502E]',
                      )}
                    />
                    <p className="text-sm font-medium">{creditBalance}</p>
                  </div>
                </div>
              </div>
            )}
          </div>
          {ready && !authenticated && (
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
    </>
  );
};
