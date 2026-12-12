import type { NextApiResponse } from 'next';

import { internalErrorBody } from '@/lib/server/api-error';
import logger from '@/lib/server/log';
import { prisma } from '@/prisma';
import { omitUndefined } from '@/utils/omit-undefined';
import { safeStringify } from '@/utils/safeStringify';

import { queueAgent } from '@/features/agents/utils/queueAgent';
import type { NextApiRequestWithUser } from '@/features/auth/types';
import { withAuth } from '@/features/auth/utils/withAuth';
import { submissionSchema } from '@/features/listings/utils/submissionFormSchema';
import {
  SubmissionRefusal,
  validateSubmissionRequest,
} from '@/features/listings/utils/validateSubmissionRequest';

export async function updateSubmission(
  userId: string,
  listingId: string,
  data: any,
  listing: any,
  options?: { isAgent?: boolean; agentId?: string },
) {
  const user = await prisma.user.findUniqueOrThrow({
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
    await prisma.user.update({
      where: { id: userId },
      data: { telegram: validatedData.telegram },
    });
  }

  const existingSubmission = await prisma.submission.findFirst({
    where:
      options?.isAgent && options.agentId
        ? { listingId, agentId: options.agentId }
        : { userId, listingId },
    select: {
      id: true,
      status: true,
      label: true,
    },
  });

  if (!existingSubmission) {
    throw new SubmissionRefusal(404, 'Submission not found');
  }
  if (
    existingSubmission.status === 'Rejected' ||
    existingSubmission.label === 'Spam'
  ) {
    throw new SubmissionRefusal(
      409,
      'Submission cannot be edited after rejection',
    );
  }

  const formattedData = {
    link: validatedData.link || '',
    tweet: validatedData.tweet || '',
    otherInfo: validatedData.otherInfo || '',
    eligibilityAnswers: validatedData.eligibilityAnswers || [],
    ask: validatedData.ask || 0,
    telegram: submissionTelegram,
  };

  return prisma.submission.update({
    where: { id: existingSubmission.id },
    data: formattedData,
  });
}

async function submission(req: NextApiRequestWithUser, res: NextApiResponse) {
  const { userId } = req;
  const { listingId, ...submissionData } = req.body;

  logger.debug(`Request body: ${safeStringify(req.body)}`);
  logger.debug(`User: ${safeStringify(userId)}`);

  if (!listingId) {
    return res.status(400).json({
      error: 'Missing required field',
      message: 'Listing ID is required',
    });
  }

  try {
    const { listing, user } = await validateSubmissionRequest(
      userId as string,
      listingId,
      { skipLocationCooldown: true },
    );

    if (listing.isPro && !user.isPro) {
      logger.warn(
        `User ${userId} attempted to update pro listing submission without pro membership`,
      );
      return res.status(403).json({
        error: 'Pro membership required',
        message:
          'You need a Pro membership to update submissions for this listing.',
      });
    }

    const result = await updateSubmission(
      userId as string,
      listingId,
      submissionData,
      listing,
    );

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
