import { Queue } from 'bullmq';
import Redis from 'ioredis';

import logger from '@/lib/server/log';

import { deliverQueuedEmail } from './deliver-queued-email';
import { isLiveEmailEnabled } from './resend';

type EmailType =
  | 'addPayment'
  | 'announceWinners'
  | 'application'
  | 'commentSponsor'
  | 'commentActivity'
  | 'createListing'
  | 'deadlineExtended'
  | 'submissionRejected'
  | 'submissionLike'
  | 'powLike'
  | 'submissionSponsor'
  | 'submissionTalent'
  | 'STWinners'
  | 'nonSTWinners'
  | 'commentReply'
  | 'commentTag'
  | 'scoutInvite'
  | 'spamCredit'
  | 'telegramNewListing';

interface EmailNotificationParams {
  type: EmailType;
  id: string;
  userId?: string | undefined;
  otherInfo?: any | undefined;
  triggeredBy: any;
  delay?: number | undefined;
}

let emailQueue: Queue | undefined;

function getEmailQueue(): Queue {
  const url = process.env.REDIS_URL;
  if (url === undefined || url.length === 0) {
    throw new Error('REDIS_URL is unset');
  }
  if (emailQueue === undefined) {
    const connection = new Redis(url, { maxRetriesPerRequest: null });
    emailQueue = new Queue('logicQueue', { connection });
  }
  return emailQueue;
}

export async function queueEmail({
  type,
  id,
  userId, // pass userId of the person you are sending the email to
  otherInfo,
  triggeredBy,
  delay,
}: EmailNotificationParams): Promise<void> {
  logger.info(
    `Queueing email notification: type=${type}, userId=${userId}, id=${id}, triggeredBy=${triggeredBy}`,
  );

  if (
    !isLiveEmailEnabled() ||
    process.env.REDIS_URL === undefined ||
    process.env.REDIS_URL.length === 0
  ) {
    // Non-production always captures inline. Redis is also disabled for
    // launch; restore the production queue after launch.
    await deliverQueuedEmail({ type, id, userId });
    return;
  }

  try {
    const job = await getEmailQueue().add(
      'processLogic',
      {
        type,
        id,
        userId,
        otherInfo,
      },
      {
        attempts: 3,
        backoff: { type: 'exponential', delay: 1000 },
        priority: 1,
        removeOnComplete: true,
        removeOnFail: 500,
        ...(delay === undefined ? {} : { delay }),
      },
    );

    logger.info(
      `Email notification queued successfully: jobId=${job.id}, type=${type}, userId=${userId}`,
    );

    return;
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    const errorStack = error instanceof Error ? error.stack : undefined;

    logger.error({
      message: `Failed to queue email notification: type=${type}, userId=${userId}, id=${id}`,
      error: errorMessage,
      stack: errorStack,
      metadata: { type, id, userId },
    });

    throw new Error(`Failed to queue email notification: ${errorMessage}`);
  }
}
