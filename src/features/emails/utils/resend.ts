import { Resend } from 'resend';

let resendClient: Resend | undefined;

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
