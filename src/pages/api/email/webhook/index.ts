import type { IncomingHttpHeaders } from 'node:http';
import { buffer } from 'micro';
import type { NextApiRequest, NextApiResponse } from 'next';

import { internalErrorBody } from '@/lib/server/api-error';
import logger from '@/lib/server/log';
import { webhook } from '@/lib/webhook';
import { prisma } from '@/prisma';
import { PrismaClientKnownRequestError } from '@/prisma/internal/prismaNamespace';

import { isAcceptableEmail } from '@/features/auth/utils/email';

export const config = {
  api: {
    bodyParser: false,
  },
};

type EmailType =
  | 'email.delivered'
  | 'email.delivery_delayed'
  | 'email.complained'
  | 'email.bounced'
  | 'email.opened'
  | 'email.clicked';

interface WebhookEvent {
  created_at: string;
  data: {
    created_at: string;
    email_id: string;
    from: string;
    subject: string;
    to: string[];
  };
  type: EmailType;
}

async function deleteEmailSettings(recipientEmail: string) {
  logger.info('Deleting email settings after a bounce or complaint');

  const users = await prisma.user.findMany({
    where: { email: recipientEmail },
    select: { id: true },
  });

  if (users.length > 0) {
    for (const user of users) {
      await prisma.emailSettings.deleteMany({
        where: { userId: user.id },
      });
      logger.info(`Deleted email settings for user ID: ${user.id}`);
    }
  } else {
    logger.info('No user found for the email recipient');
  }
}

async function handleEmailBounce(recipientEmail: string, isValid: boolean) {
  if (!isValid) {
    await prisma.blockedEmail.create({
      data: {
        email: recipientEmail,
      },
    });
    return;
  }

  const last6Emails = await prisma.resendLogs.findMany({
    where: {
      email: recipientEmail,
    },
    orderBy: {
      createdAt: 'desc',
    },
    take: 6,
  });

  const bouncedCount = last6Emails.filter(
    (email) => email.status === 'email.bounced',
  ).length;
  const delayedCount = last6Emails.filter(
    (email) => email.status === 'email.delivery_delayed',
  ).length;

  const lastThreeAreBounced = last6Emails
    .slice(0, 3)
    .every((email) => email.status === 'email.bounced');

  const highFailureTrend = bouncedCount + delayedCount >= 6;
  const allDelays = delayedCount === 6;
  const highBounceRatio = bouncedCount / last6Emails.length > 0.5;

  if (lastThreeAreBounced || highFailureTrend || allDelays || highBounceRatio) {
    await deleteEmailSettings(recipientEmail);
  } else {
    logger.info('Bounce history did not meet unsubscribe criteria');
  }
}

function headerValue(
  headers: IncomingHttpHeaders,
  name: string,
): string | undefined {
  const raw = headers[name];
  const value = Array.isArray(raw) ? raw[0] : raw;
  const trimmed = value?.trim();
  if (trimmed === undefined || trimmed.length === 0) {
    return undefined;
  }
  return trimmed;
}

function deliveryEventId(headers: IncomingHttpHeaders): string | undefined {
  return headerValue(headers, 'svix-id') ?? headerValue(headers, 'webhook-id');
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof PrismaClientKnownRequestError && error.code === 'P2002'
  );
}

async function claimDeliveryEvent(
  eventId: string,
): Promise<'claimed' | 'duplicate'> {
  try {
    await prisma.resendWebhookDelivery.create({
      data: { eventId },
    });
    return 'claimed';
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return 'duplicate';
    }
    throw error;
  }
}

const webhooks = async (req: NextApiRequest, res: NextApiResponse) => {
  const { method } = req;

  switch (method) {
    case 'POST': {
      try {
        const payload = (await buffer(req)).toString();
        const verified = webhook.verify(payload, req.headers);
        if (!verified.ok) {
          return res.status(verified.status).json({ error: 'Unauthorized' });
        }

        const event = verified.event as WebhookEvent;
        const recipientEmail = event.data.to[0];

        if (!recipientEmail) {
          return res.status(400).json({ error: 'No recipient email found' });
        }

        const eventId = deliveryEventId(req.headers);
        if (eventId === undefined) {
          return res.status(401).json({ error: 'Unauthorized' });
        }

        const claim = await claimDeliveryEvent(eventId);
        if (claim === 'duplicate') {
          return res.status(200).end();
        }

        // Convert email to lowercase to ensure consistency
        const normalizedEmail = recipientEmail.toLowerCase();

        if (event.type === 'email.bounced') {
          await handleEmailBounce(
            normalizedEmail,
            isAcceptableEmail(normalizedEmail),
          );
        } else if (event.type === 'email.complained') {
          await deleteEmailSettings(normalizedEmail);
        }

        await prisma.resendLogs.create({
          data: {
            email: normalizedEmail,
            subject: event.data.subject,
            status: event.type,
          },
        });

        return res.status(200).end();
      } catch (error) {
        return res.status(500).json(internalErrorBody(error));
      }
    }
    default:
      res.setHeader('Allow', ['POST']);
      res.status(405).end(`Method ${method} Not Allowed`);
  }
};

export default webhooks;
