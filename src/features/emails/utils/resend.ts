import { Resend } from 'resend';

const apiKey = process.env.RESEND_API_KEY?.trim();

export const resend = new Resend(
  apiKey !== undefined && apiKey.length > 0 ? apiKey : 're_unset',
);
