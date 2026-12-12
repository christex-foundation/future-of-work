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
    <main className="grid min-h-screen place-items-center p-6">
      <button
        type="button"
        onClick={onSignIn}
        disabled={intent}
        aria-busy={intent}
      >
        {intent ? 'Loading…' : 'Sign in'}
      </button>
    </main>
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
