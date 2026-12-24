// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

import {
  emailCodeResendLabel,
  shouldShowEmailCodeResend,
} from '../email-code-resend';

type EmailCodeResendControlProps = {
  readonly emailError: string;
  readonly remainingSeconds: number;
  readonly sending: boolean;
  readonly onResend: () => void;
};

/**
 * Resend on the email-code step. Mounted after an invalid or expired code
 * so the accessible name matches `/resend/i`.
 */
export function EmailCodeResendControl({
  emailError,
  remainingSeconds,
  sending,
  onResend,
}: EmailCodeResendControlProps) {
  if (!shouldShowEmailCodeResend(emailError)) {
    return null;
  }
  const disabled = remainingSeconds > 0 || sending;
  return (
    <button
      type="button"
      className="mt-1 text-xs font-semibold text-[#C4502E] underline-offset-2 hover:underline disabled:pointer-events-none disabled:no-underline disabled:opacity-50"
      disabled={disabled}
      onClick={onResend}
    >
      {emailCodeResendLabel(remainingSeconds)}
    </button>
  );
}
