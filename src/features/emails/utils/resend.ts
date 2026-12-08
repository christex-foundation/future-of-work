import type { ReactElement } from 'react';
import type { CreateEmailOptions } from 'resend';
import { Resend } from 'resend';

import logger from '@/lib/server/log';

let resendClient: Resend | undefined;

export type SendEmailResult =
  | { readonly outcome: 'captured' }
  | { readonly outcome: 'sent'; readonly id: string | undefined }
  | { readonly outcome: 'skipped' }
  | { readonly outcome: 'failed'; readonly reason: string };

export type SendEmailInput = {
  readonly template: string;
  readonly from: string;
  readonly to: string | readonly string[];
  readonly subject: string;
  readonly react?: ReactElement;
  readonly text?: string;
  readonly replyTo?: string | undefined;
};

/**
 * Live mail is allowed only when APP_ENV is exactly production.
 * Any other value, including unset, is a no-send capture.
 */
export function isLiveEmailEnabled(): boolean {
  return process.env.APP_ENV?.trim() === 'production';
}

function toRecipients(to: string | readonly string[]): string | string[] {
  return typeof to === 'string' ? to : [...to];
}

function redactReason(error: unknown): string {
  const reason = error instanceof Error ? error.message : String(error);
  return reason.replace(/[^\s@]+@[^\s@]+/g, '[redacted]');
}

function getResend(): Resend | undefined {
  if (!isLiveEmailEnabled()) {
    return undefined;
  }
  const apiKey = process.env.RESEND_API_KEY;
  if (apiKey === undefined || apiKey.length === 0) {
    return undefined;
  }
  if (resendClient === undefined) {
    resendClient = new Resend(apiKey);
  }
  return resendClient;
}

/**
 * Sends through the provider in production. Otherwise logs the template
 * name and returns captured. The log line never includes the address,
 * recipient domain, or body.
 */
export async function sendEmail(
  input: SendEmailInput,
): Promise<SendEmailResult> {
  if (!isLiveEmailEnabled()) {
    logger.info(`Email captured: template=${input.template}`);
    const { persistCapturedMail } = await import('./mail-capture');
    await persistCapturedMail(input);
    return { outcome: 'captured' };
  }
  const client = getResend();
  if (client === undefined) {
    logger.error(`Email skipped: template=${input.template}`);
    return { outcome: 'skipped' };
  }
  try {
    const to = toRecipients(input.to);
    const payload = (
      input.text !== undefined
        ? {
            from: input.from,
            to,
            subject: input.subject,
            text: input.text,
            replyTo: input.replyTo,
          }
        : {
            from: input.from,
            to,
            subject: input.subject,
            react: input.react,
            replyTo: input.replyTo,
          }
    ) as CreateEmailOptions;
    const { data, error } = await client.emails.send(payload);
    if (error) {
      return { outcome: 'failed', reason: redactReason(error.message) };
    }
    return { outcome: 'sent', id: data?.id };
  } catch (error: unknown) {
    return { outcome: 'failed', reason: redactReason(error) };
  }
}
