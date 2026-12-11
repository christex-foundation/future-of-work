import dynamic from 'next/dynamic';
import Link from 'next/link';
import type { Dispatch, SetStateAction } from 'react';

import MdOutlineEmail from '@/components/icons/MdOutlineEmail';
import { Button } from '@/components/ui/button';
import { CopyButton } from '@/components/ui/copy-tooltip';
import { TERMS_OF_USE } from '@/constants/TERMS_OF_USE';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { getURL } from '@/utils/validUrl';

const EmailSignIn = dynamic(
  () => import('./EmailSignIn').then((mod) => mod.EmailSignIn),
  { ssr: false },
);

interface SigninProps {
  loginStep: number;
  setLoginStep: Dispatch<SetStateAction<number>>;
  redirectTo?: string | undefined;
  onSuccess?: (() => void) | undefined;
}

export const SignIn = ({
  loginStep,
  setLoginStep,
  redirectTo,
  onSuccess,
}: SigninProps) => {
  const isMD = useBreakpoint('md');

  return (
    <div className="mt-6 px-9">
      {loginStep === 0 ? (
        <div className="flex flex-col gap-3">
          <Button
            variant="outline"
            size="lg"
            className="h-12 w-full gap-2.5 rounded-[13px] border border-[#E6DCC9] bg-transparent text-[15px] font-semibold text-[#221A14] shadow-none transition-all hover:border-[#d9ccb2] hover:bg-[#F2EAD9] hover:text-[#221A14]"
            onClick={() => setLoginStep(1)}
          >
            <MdOutlineEmail className="text-[#6B7A4F]" />
            <span>Continue with Email</span>
          </Button>
        </div>
      ) : (
        <EmailSignIn redirectTo={redirectTo} onSuccess={onSuccess} />
      )}

      <p className="mt-5 text-[12px] leading-[1.5] text-[#5C5147]">
        By using this site, you agree to our{' '}
        <Link
          href={TERMS_OF_USE}
          className="font-semibold text-[#C4502E] hover:text-[#A83F22] hover:underline hover:underline-offset-2"
          target="_blank"
          rel="noopener noreferrer"
        >
          Terms of Use
        </Link>{' '}
        and{' '}
        <Link
          href={`${getURL()}earn/privacy-policy.pdf`}
          className="font-semibold text-[#C4502E] hover:text-[#A83F22] hover:underline hover:underline-offset-2"
          target="_blank"
          rel="noopener noreferrer"
        >
          Privacy Policy
        </Link>
        .
      </p>

      <p className="mt-3.5 border-t border-[#E6DCC9] pt-3 text-[11.5px] text-[#5C5147]">
        Need help? Reach out at{' '}
        {isMD ? (
          <CopyButton
            text="eng@christex.foundation"
            contentProps={{
              className: 'px-1.5 py-0.5 text-[0.6875rem]',
            }}
          >
            <span className="font-semibold text-[#C4502E] hover:underline hover:underline-offset-2">
              eng@christex.foundation
            </span>
          </CopyButton>
        ) : (
          <a
            href="mailto:eng@christex.foundation"
            className="font-semibold text-[#C4502E] hover:underline hover:underline-offset-2"
            target="_blank"
            rel="noopener noreferrer"
          >
            eng@christex.foundation
          </a>
        )}
      </p>
    </div>
  );
};
