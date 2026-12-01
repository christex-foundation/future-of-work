import type { NextApiRequest, NextApiResponse } from 'next';
import { createHash } from 'node:crypto';
import { z } from 'zod';

import { clientIp } from '@/lib/client-ip';
import logger from '@/lib/server/log';
import { supportEmailRateLimiter } from '@/lib/ratelimit';
import { checkAndApplyRateLimitPages } from '@/lib/rateLimiterService';
import { enterRequestId } from '@/lib/request-context';
import { requestIdFromNodeHeader } from '@/lib/request-id';

import { supportEmailTemplate } from '@/features/emails/components/supportEmailTemplate';
import { getResend } from '@/features/emails/utils/resend';

const blockedEmailDomains = new Set([
  'example.com',
  'example.net',
  'example.org',
  'invalid',
  'localhost',
  'test.com',
]);

const supportEmailSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email()
    .refine(
      (email) => !blockedEmailDomains.has(email.split('@').at(-1) ?? ''),
      {
        message: 'Please use a valid email address',
      },
    ),
  subject: z.string().trim().min(1),
  description: z.string().trim().min(10),
});

type SuccessResponse = {
  success: boolean;
  messageId?: string;
};

type ErrorResponse = {
  error: string | z.ZodIssue[];
  message?: string;
  retryAfter?: number;
};

function hashEmail(email: string): string {
  return createHash('sha256').update(email).digest('hex');
}

function fieldNames(body: unknown): string {
  if (body === null || typeof body !== 'object') {
    return 'none';
  }
  return Object.keys(body).sort().join(',');
}

function getRequestIp(req: NextApiRequest): string {
  return clientIp({
    headers: req.headers,
    socketAddress: req.socket.remoteAddress,
  });
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<SuccessResponse | ErrorResponse>,
) {
  enterRequestId(requestIdFromNodeHeader(req.headers['x-request-id']));
  if (req.method !== 'POST') {
    return res.status(405).json({ error: `Method ${req.method} Not Allowed` });
  }

  try {
    const body = req.body;
    logger.debug(`Support request fields: ${fieldNames(body)}`);

    const ip = getRequestIp(req);

    const ipRateLimitAllowed = await checkAndApplyRateLimitPages({
      limiter: supportEmailRateLimiter,
      identifier: `ip:${ip}`,
      routeName: 'support_email_ip',
      res,
    });
    if (!ipRateLimitAllowed) return;
    const { email, subject, description } = supportEmailSchema.parse(body);

    const emailRateLimitAllowed = await checkAndApplyRateLimitPages({
      limiter: supportEmailRateLimiter,
      identifier: `email:${hashEmail(email)}`,
      routeName: 'support_email_email',
      res,
    });
    if (!emailRateLimitAllowed) return;

    const resend = getResend();
    if (resend === undefined) {
      logger.error('Email skipped: type=support, userId=undefined');
      return res.status(500).json({ error: 'Failed to send email' });
    }

    logger.info('Sending Support Request Email');
    const { data, error } = await resend.emails.send({
      from: `Earn Support Form <support-form@superteamearn.com>`,
      to: ['support@superteam.fun'],
      replyTo: email,
      subject: `Support Request: ${subject}`,
      react: supportEmailTemplate({ from: email, subject, description }),
    });

    if (error) {
      logger.error('Error sending support email');
      return res.status(500).json({ error: 'Failed to send email' });
    }

    return res.status(200).json({ success: true, messageId: data?.id });
  } catch (error) {
    if (error instanceof z.ZodError) {
      logger.error('Invalid support email request');
      return res.status(400).json({ error: error.errors });
    }

    logger.error('Error in support email API');
    return res.status(500).json({ error: 'Internal server error' });
  }
}
