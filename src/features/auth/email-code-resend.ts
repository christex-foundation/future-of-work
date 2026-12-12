// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

export const EMAIL_CODE_RESEND_COOLDOWN_MS = 30_000;

export const INVALID_EMAIL_CODE_MESSAGE = 'Invalid code. Please try again.';

export const EMAIL_CODE_RESEND_FAILED_MESSAGE =
  'Could not resend the code. Please try again.';

export type EmailCodeSend = (input: {
  readonly email: string;
}) => Promise<unknown>;

export type EmailCodeResendResult =
  | { readonly status: 'started'; readonly lastSentAtMs: number }
  | { readonly status: 'cooldown' }
  | { readonly status: 'failed' };

/**
 * Seconds left before {@link requestEmailCodeResend} will send again.
 */
export const emailCodeResendRemainingSeconds = (
  lastSentAtMs: number | null,
  nowMs: number,
): number => {
  if (lastSentAtMs === null) {
    return 0;
  }
  const remainingMs = lastSentAtMs + EMAIL_CODE_RESEND_COOLDOWN_MS - nowMs;
  if (remainingMs <= 0) {
    return 0;
  }
  return Math.ceil(remainingMs / 1000);
};

export const emailCodeResendLabel = (remainingSeconds: number): string => {
  if (remainingSeconds > 0) {
    return `Resend in ${remainingSeconds}s`;
  }
  return 'Resend';
};

export const shouldShowEmailCodeResend = (emailError: string): boolean =>
  emailError === INVALID_EMAIL_CODE_MESSAGE ||
  emailError === EMAIL_CODE_RESEND_FAILED_MESSAGE;

/**
 * Re-sends the Privy email login code, or refuses while the client cooldown
 * is running.
 */
export const requestEmailCodeResend = async (input: {
  readonly email: string;
  readonly nowMs: number;
  readonly lastSentAtMs: number | null;
  readonly sendCode: EmailCodeSend;
}): Promise<EmailCodeResendResult> => {
  if (emailCodeResendRemainingSeconds(input.lastSentAtMs, input.nowMs) > 0) {
    return { status: 'cooldown' };
  }
  try {
    await input.sendCode({ email: input.email });
  } catch {
    return { status: 'failed' };
  }
  return { status: 'started', lastSentAtMs: input.nowMs };
};
