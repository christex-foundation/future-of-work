import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { useRouter } from 'next/router';
import posthog from '@/lib/analytics';
import { useCallback, useEffect, useState } from 'react';
import type { ComponentType } from 'react';

import { restorePendingLogin } from '@/features/auth/auth-facade';
import type { LoginProps } from '@/features/auth/components/Login';
import { useAuth } from '@/features/auth/use-auth';
import { useDisclosure } from '@/hooks/use-disclosure';
import type { TokenAsset } from '@/features/wallet/types/TokenAsset';

import { BottomBar } from './BottomBar';
import { DesktopNavbar } from './DesktopNavbar';
import { MobileNavbar } from './MobileNavbar';

type WalletDrawerProps = {
  readonly tokens: TokenAsset[];
  readonly isLoading: boolean;
  readonly error: Error | null;
  readonly isOpen: boolean;
  readonly onClose: () => void;
};

type OpenCloseProps = {
  readonly isOpen: boolean;
  readonly onClose: () => void;
};

export const loadHeaderLogin = (): Promise<ComponentType<LoginProps>> =>
  import('@/features/auth/components/login-lazy').then((mod) => mod.LoginLazy);

export const Header = () => {
  const { authenticated, ready, requestAuth, mounted } = useAuth();
  const searchParams = useSearchParams();
  const router = useRouter();

  const {
    isOpen: isLoginOpen,
    onOpen: onLoginOpen,
    onClose: onLoginClose,
  } = useDisclosure();

  const {
    isOpen: isSearchOpen,
    onOpen: onSearchOpen,
    onClose: onSearchClose,
  } = useDisclosure();

  const {
    isOpen: isWalletOpen,
    onOpen: onWalletOpen,
    onClose: onWalletClose,
  } = useDisclosure();

  const {
    isOpen: isCreditOpen,
    onOpen: onCreditOpen,
    onClose: onCreditClose,
  } = useDisclosure();

  const {
    isOpen: isReferralOpen,
    onOpen: onReferralOpen,
    onClose: onReferralClose,
  } = useDisclosure();

  const [loginView, setLoginView] = useState<ComponentType<LoginProps> | null>(
    null,
  );
  const [searchView, setSearchView] =
    useState<ComponentType<OpenCloseProps> | null>(null);
  const [walletView, setWalletView] =
    useState<ComponentType<WalletDrawerProps> | null>(null);
  const [walletQuery, setWalletQuery] = useState<{
    readonly queryKey: readonly unknown[];
    readonly queryFn: (context: unknown) => Promise<TokenAsset[]>;
  } | null>(null);
  const [creditView, setCreditView] =
    useState<ComponentType<OpenCloseProps> | null>(null);
  const [referralView, setReferralView] =
    useState<ComponentType<OpenCloseProps> | null>(null);
  const [bountySnackbarView, setBountySnackbarView] =
    useState<ComponentType | null>(null);
  const [sponsorSnackbarView, setSponsorSnackbarView] =
    useState<ComponentType | null>(null);

  const showBountySnackbar =
    router.asPath.split('/')[1] === 'earn' &&
    router.asPath.split('/')[2] === 'listings';
  const showSponsorSnackbar =
    router.asPath === '/earn' || router.pathname === '/earn';

  const openLogin = useCallback(() => {
    requestAuth();
    onLoginOpen();
  }, [onLoginOpen, requestAuth]);

  useEffect(() => {
    if (restorePendingLogin(mounted)) {
      onLoginOpen();
    }
  }, [mounted, onLoginOpen]);

  useEffect(() => {
    if (!isLoginOpen || loginView) {
      return;
    }
    let cancelled = false;
    void loadHeaderLogin().then((View) => {
      if (!cancelled) {
        setLoginView(() => View);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isLoginOpen, loginView]);

  useEffect(() => {
    if (!isSearchOpen || searchView) {
      return;
    }
    let cancelled = false;
    void import('@/features/search/components/SearchModal').then((mod) => {
      if (!cancelled) {
        setSearchView(() => mod.SearchModal);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isSearchOpen, searchView]);

  useEffect(() => {
    if (!isWalletOpen || (walletView && walletQuery)) {
      return;
    }
    let cancelled = false;
    void Promise.all([
      import('@/features/wallet/components/wallet-drawer-lazy'),
      import('@/features/wallet/queries/fetch-assets'),
    ]).then(([drawer, assets]) => {
      if (!cancelled) {
        setWalletView(() => drawer.WalletDrawerLazy);
        setWalletQuery({
          queryKey: assets.tokenAssetsQuery.queryKey,
          queryFn: async (context: unknown): Promise<TokenAsset[]> => {
            const fn = assets.tokenAssetsQuery.queryFn;
            if (fn === undefined) {
              return [];
            }
            return await fn(context as never);
          },
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isWalletOpen, walletView, walletQuery]);

  useEffect(() => {
    if (!isCreditOpen || creditView) {
      return;
    }
    let cancelled = false;
    void import('@/features/credits/components/CreditDrawer').then((mod) => {
      if (!cancelled) {
        setCreditView(() => mod.CreditDrawer);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isCreditOpen, creditView]);

  useEffect(() => {
    if (!isReferralOpen || referralView) {
      return;
    }
    let cancelled = false;
    void import('@/features/credits/components/ReferralModal').then((mod) => {
      if (!cancelled) {
        setReferralView(() => mod.ReferralModal);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isReferralOpen, referralView]);

  useEffect(() => {
    if (!showBountySnackbar || bountySnackbarView) {
      return;
    }
    let cancelled = false;
    void import('./BountySnackbar').then((mod) => {
      if (!cancelled) {
        setBountySnackbarView(() => mod.BountySnackbar);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [showBountySnackbar, bountySnackbarView]);

  useEffect(() => {
    if (!showSponsorSnackbar || sponsorSnackbarView) {
      return;
    }
    let cancelled = false;
    void import(
      '@/features/home/components/SponsorStage/SponsorStageSnackbar'
    ).then((mod) => {
      if (!cancelled) {
        setSponsorSnackbarView(() => mod.SponsorStageSnackbar);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [showSponsorSnackbar, sponsorSnackbarView]);

  function searchOpenWithEvent() {
    posthog.capture('initiate_search');
    onSearchOpen();
  }

  const openWalletWithEvent = () => {
    posthog.capture('open_wallet_drawer');
    onWalletOpen();
  };

  const openCreditWithEvent = () => {
    posthog.capture('open_credits');
    onCreditOpen();
  };

  const openReferralWithEvent = () => {
    posthog.capture('open_referrals');
    onReferralOpen();
  };

  useEffect(() => {
    const checkHashAndOpenModal = () => {
      const hashHasEmail = window.location.hash === '#emailPreferences';
      const hashHasWallet = window.location.hash === '#wallet';
      const hashHasDispute =
        window.location.hash.startsWith('#dispute-submission-') || false;
      const hasLoginParam = searchParams?.get('login') !== null;

      if (
        (hashHasEmail || hashHasWallet || hashHasDispute || hasLoginParam) &&
        ready &&
        !authenticated
      ) {
        openLogin();
      }
    };

    checkHashAndOpenModal();
  }, [isLoginOpen, openLogin, ready, authenticated, searchParams]);

  useEffect(() => {
    const checkHashAndOpenModal = () => {
      const url = window.location.href;
      const hashIndex = url.indexOf('#');
      const afterHash = hashIndex !== -1 ? url.substring(hashIndex + 1) : '';
      const [hashValue] = afterHash.split('?');
      const hashHasWallet = hashValue === 'wallet';
      const hashHasDispute =
        hashValue?.startsWith('dispute-submission-') || false;

      if (hashHasWallet) {
        openWalletWithEvent();
      } else if (hashHasDispute && authenticated) {
        openCreditWithEvent();
      }
    };

    checkHashAndOpenModal();
  }, [isWalletOpen, onWalletOpen, authenticated, onCreditOpen]);

  const {
    data: tokens,
    isLoading,
    error,
  } = useQuery({
    queryKey: walletQuery?.queryKey ?? ['wallet', 'assets', 'idle'],
    queryFn: walletQuery?.queryFn ?? (async () => []),
    enabled: Boolean(isWalletOpen && walletQuery),
    staleTime: Infinity,
    gcTime: 1000 * 60 * 60 * 24,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });

  const LoginView = loginView;
  const SearchView = searchView;
  const WalletView = walletView;
  const CreditView = creditView;
  const ReferralView = referralView;
  const BountySnackbarView = bountySnackbarView;
  const SponsorSnackbarView = sponsorSnackbarView;

  return (
    <>
      {isLoginOpen && LoginView ? (
        <LoginView
          isOpen={isLoginOpen}
          onClose={onLoginClose}
          onOpen={openLogin}
        />
      ) : null}
      {BountySnackbarView ? <BountySnackbarView /> : null}
      <div className="sticky top-0 z-40">
        <DesktopNavbar
          onLoginOpen={openLogin}
          onSearchOpen={searchOpenWithEvent}
          onWalletOpen={openWalletWithEvent}
          onCreditOpen={openCreditWithEvent}
          onReferralOpen={openReferralWithEvent}
        />
        {SponsorSnackbarView ? <SponsorSnackbarView /> : null}
      </div>
      <MobileNavbar
        onLoginOpen={openLogin}
        onCreditOpen={openCreditWithEvent}
        onReferralOpen={openReferralWithEvent}
      />
      {SearchView ? (
        <SearchView isOpen={isSearchOpen} onClose={onSearchClose} />
      ) : null}
      <div className="fixed bottom-0 z-60 w-full">
        <BottomBar
          onSearchOpen={searchOpenWithEvent}
          onWalletOpen={openWalletWithEvent}
          onLoginOpen={openLogin}
        />
      </div>
      {isWalletOpen && mounted && WalletView ? (
        <WalletView
          tokens={tokens || []}
          isLoading={isLoading}
          error={error ?? null}
          isOpen={isWalletOpen}
          onClose={onWalletClose}
        />
      ) : null}
      {ReferralView ? (
        <ReferralView isOpen={isReferralOpen} onClose={onReferralClose} />
      ) : null}
      {CreditView ? (
        <CreditView isOpen={isCreditOpen} onClose={onCreditClose} />
      ) : null}
    </>
  );
};
