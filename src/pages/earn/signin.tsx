// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { ComponentType } from 'react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';

import type { LoginProps } from '@/features/auth/components/Login';
import {
  beginEarnSigninIntent,
  earnSigninShell,
  isEarnSigninStarted,
} from '@/features/auth/earn-signin-intent';
import { useAuth } from '@/features/auth/use-auth';

type LoadedLogin = {
  readonly View: ComponentType<LoginProps>;
};

const noopClose = (): void => {};

function SigninShell({
  intent,
  onSignIn,
}: {
  readonly intent: boolean;
  readonly onSignIn: () => void;
}) {
  return (
    <div className="relative flex min-h-screen w-full items-center justify-center bg-[#FBF7EF] px-5 py-16">
      <div className="w-full max-w-[460px] rounded-[22px] border border-[#E6DCC9] bg-white p-8 shadow-[0_30px_80px_-32px_rgba(34,22,14,0.5)] md:p-10">
        <p className="text-[11.5px] font-semibold tracking-[0.2em] text-[#C4502E] uppercase">
          Join Future of Work
        </p>
        <h1 className="mt-2.5 font-serif text-[27px] leading-[1.1] font-normal tracking-[-0.01em] text-[#221A14]">
          You&apos;re one step away
        </h1>
        <p className="mt-1.5 text-[14.5px] text-[#5C5147]">
          from earning in global standards
        </p>
        <button
          type="button"
          onClick={onSignIn}
          disabled={intent}
          aria-busy={intent}
          className="mt-7 h-12 w-full rounded-full bg-[#2C3A2E] px-6 text-[15px] font-semibold text-[#FBF7EF] hover:bg-[#3C4D3D] disabled:opacity-60"
        >
          {intent ? (
            <span className="inline-flex items-center justify-center gap-2">
              <span
                className="size-4 animate-spin rounded-full border-2 border-[#E6DCC9] border-t-[#FBF7EF]"
                aria-hidden="true"
              />
              Loading&hellip;
            </span>
          ) : (
            'Sign in'
          )}
        </button>
      </div>
    </div>
  );
}

export default function SigninPage() {
  const [redirectPath, setRedirectPath] = useState<string | undefined>(
    undefined,
  );
  const [intent, setIntent] = useState(isEarnSigninStarted);
  const [login, setLogin] = useState<LoadedLogin | null>(null);
  const { requestAuth } = useAuth();

  useEffect(() => {
    const savedPath = window.localStorage.getItem('loginRedirectPath');
    if (savedPath) {
      setTimeout(() => {
        setRedirectPath(savedPath);
        window.localStorage.removeItem('loginRedirectPath');
      }, 0);
    }

    toast.error('There was an error. You need to sign in again.');
  }, []);

  const onSignIn = useCallback((): void => {
    setIntent(true);
    beginEarnSigninIntent(requestAuth);
  }, [requestAuth]);

  useEffect(() => {
    if (!intent || login) {
      return;
    }
    let cancelled = false;
    void import('@/features/auth/components/login-lazy').then((mod) => {
      if (!cancelled) {
        setLogin({ View: mod.LoginLazy });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [intent, login]);

  const shell = earnSigninShell(intent, login !== null);
  const LoginView = login?.View;

  return (
    <>
      {shell.kind !== 'login' ? (
        <SigninShell intent={shell.kind === 'loading'} onSignIn={onSignIn} />
      ) : null}
      {LoginView ? (
        <LoginView
          isOpen={true}
          onClose={noopClose}
          redirectTo={redirectPath}
        />
      ) : null}
    </>
  );
}
