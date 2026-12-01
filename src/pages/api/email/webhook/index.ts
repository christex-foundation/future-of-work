import axios from 'axios';
import { type IncomingMessage } from 'http';
import { buffer } from 'micro';
import type { NextApiRequest, NextApiResponse } from 'next';
import { type WebhookRequiredHeaders } from 'svix';

import logger from '@/lib/server/log';
import { webhook } from '@/lib/webhook';
import { prisma } from '@/prisma';
import { getURL } from '@/utils/validUrl';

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

const webhooks = async (req: NextApiRequest, res: NextApiResponse) => {
  const { method } = req;

  switch (method) {
    case 'POST': {
      try {
        const payload = (await buffer(req)).toString();
        const headers = req.headers as IncomingMessage['headers'] &
          WebhookRequiredHeaders;

        const event = webhook.verify(payload, headers) as WebhookEvent;

        const recipientEmail = event.data.to[0];

        if (!recipientEmail) {
          return res.status(400).json({ error: 'No recipient email found' });
        }

        // Convert email to lowercase to ensure consistency
        const normalizedEmail = recipientEmail.toLowerCase();

        if (event.type === 'email.bounced') {
          const { data } = await axios.post(`${getURL()}api/email/validate`, {
            email: normalizedEmail,
          });
          const isValid = data?.isValid ?? false;
          await handleEmailBounce(normalizedEmail, isValid);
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
        return res.status(400).send(error);
      }
    }
    default:
      res.setHeader('Allow', ['POST']);
      res.status(405).end(`Method ${method} Not Allowed`);
  }
};

export default webhooks;
