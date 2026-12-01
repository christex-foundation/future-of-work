import { Resend } from 'resend';

let resendClient: Resend | undefined;

/**
 * Builds the Resend client on first use.
 * Returns undefined when `RESEND_API_KEY` is unset or empty.
 */
export function getResend(): Resend | undefined {
  const apiKey = process.env.RESEND_API_KEY;
  if (apiKey === undefined || apiKey.length === 0) {
    return undefined;
  }
  if (resendClient === undefined) {
    resendClient = new Resend(apiKey);
  }
  return resendClient;
}
