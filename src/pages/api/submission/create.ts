import type { NextApiResponse } from 'next';

import { internalErrorBody } from '@/lib/server/api-error';
import logger from '@/lib/server/log';
import { prisma } from '@/prisma';
import type { Prisma } from '@/prisma/client';
import { omitUndefined } from '@/utils/omit-undefined';
import { safeStringify } from '@/utils/safeStringify';

import { queueAgent } from '@/features/agents/utils/queueAgent';
import type { NextApiRequestWithUser } from '@/features/auth/types';
import { withAuth } from '@/features/auth/utils/withAuth';
import { consumeCredit } from '@/features/credits/utils/allocateCredits';
import { canUserSubmit } from '@/features/credits/utils/canUserSubmit';
import { creditAggregate } from '@/features/credits/utils/creditAggregate';
import { queueEmail } from '@/features/emails/utils/queueEmail';
import { submissionSchema } from '@/features/listings/utils/submissionFormSchema';
import {
  SubmissionRefusal,
  validateSubmissionRequest,
} from '@/features/listings/utils/validateSubmissionRequest';
import { extractSocialUsername } from '@/features/social/utils/extractUsername';

export async function createSubmission(
  userId: string,
  listingId: string,
  data: any,
  listing: any,
  options?: {
    isAgent?: boolean;
    agentId?: string;
    db?: Prisma.TransactionClient;
  },
) {
  const db = options?.db ?? prisma;
  const user = await db.user.findUniqueOrThrow({
    where: { id: userId },
  });

  const validationResult = submissionSchema(
    listing,
    listing.minRewardAsk || 0,
    listing.maxRewardAsk || 0,
    user as any,
    omitUndefined({ isAgent: options?.isAgent }),
  ).safeParse(data);

  if (!validationResult.success) {
    throw new SubmissionRefusal(400, validationResult.error.flatten());
  }

  const validatedData = validationResult.data;
  const submissionTelegram =
    listing.type === 'project' ? validatedData.telegram || null : null;

  if (validatedData.telegram && !user.telegram) {
    await db.user.update({
      where: { id: userId },
      data: { telegram: validatedData.telegram },
    });
  }

  const existingSubmission = await db.submission.findFirst({
    where:
      options?.isAgent && options.agentId
        ? { listingId, agentId: options.agentId }
        : { userId, listingId },
  });

  if (existingSubmission) {
    throw new SubmissionRefusal(409, 'Submission already exists');
  }

  return db.submission.create({
    data: {
      userId,
      agentId: options?.agentId || null,
      listingId,
      link: validatedData.link || '',
      tweet: validatedData.tweet || '',
      otherInfo: validatedData.otherInfo || '',
      eligibilityAnswers: validatedData.eligibilityAnswers || [],
      ask: validatedData.ask || null,
      telegram: submissionTelegram,
    },
    include: {
      listing: {
        select: { pocId: true },
      },
    },
  });
}

async function submission(req: NextApiRequestWithUser, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const { userId } = req;

  if (!userId) {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'You must be logged in to submit a listing.',
    });
  }

  const {
    listingId,
    link,
    tweet,
    otherInfo,
    eligibilityAnswers,
    ask,
    telegram: telegramUsername,
  } = req.body;
  const telegram = extractSocialUsername('telegram', telegramUsername);

  logger.debug(`Request body: ${safeStringify(req.body)}`);
  logger.debug(`User: ${safeStringify(userId)}`);

  try {
    const { listing, user } = await validateSubmissionRequest(
      userId as string,
      listingId,
    );

    const isPro = listing.isPro;

    if (isPro && !user.isPro) {
      logger.warn(
        `User ${userId} attempted to submit pro listing without pro membership`,
      );
      return res.status(403).json({
        error: 'Pro membership required',
        message: 'You need a Pro membership to submit to this listing.',
      });
    }

    if (!isPro) {
      const hasCredits = await canUserSubmit(userId as string);
      if (!hasCredits) {
        logger.warn(`User ${userId} has insufficient credits for submission`);
        return res.status(403).json({
          error: 'Insufficient credits',
          message: 'You need at least 1 credit to make a submission.',
        });
      }
    }

    const result = await prisma.$transaction(async (tx) => {
      const created = await createSubmission(
        userId as string,
        listingId,
        { link, tweet, otherInfo, eligibilityAnswers, ask, telegram },
        listing,
        { db: tx },
      );

      if (!isPro) {
        const remaining = await creditAggregate(userId as string, tx);
        if (remaining <= 0) {
          throw new SubmissionRefusal(403, 'Insufficient credits');
        }
        await consumeCredit(userId, created.id, tx);
      }

      return created;
    });

    if (!isPro) {
      logger.info(`Consumed 1 credit from user ${userId} for submission`);
    }

    await queueEmail({
      type: 'submissionTalent',
      id: listingId,
      userId: userId as string,
      triggeredBy: userId,
    });

    try {
      if (listing.type === 'project') {
        await queueAgent({
          type: 'autoReviewProjectApplication',
          id: result.id,
        });
      }
    } catch (err) {
      logger.error(
        `Failed to queue agent job for autoReviewProjectApplication with id ${result.id}`,
      );
      logger.info(
        `Failed to queue agent job for autoReviewProjectApplication with id ${result.id}`,
      );
    }

    return res.status(200).json(result);
  } catch (error: unknown) {
    if (error instanceof SubmissionRefusal) {
      return res.status(error.status).json(error.payload);
    }
    return res.status(500).json(internalErrorBody(error));
  }
}

export default withAuth(submission);
