// used for api route, dont add use client here.
import logger from '@/lib/server/log';
import { prisma } from '@/prisma';
import { type BountiesModel } from '@/prisma/models/Bounties';
import { dayjs } from '@/utils/dayjs';

import { queueAgent } from '@/features/agents/utils/queueAgent';
import { type ListingWithSponsor } from '@/features/auth/utils/checkListingSponsorAuth';
import { queueEmail } from '@/features/emails/utils/queueEmail';

interface PostSaveParams {
  result: BountiesModel;
  originalListing?: ListingWithSponsor;
  userId: string;
  isEditing: boolean;
  isVerifying: boolean;
  reason?: string;
}

export async function handlePostSaveOperations(context: PostSaveParams) {
  const { result, originalListing, userId, isEditing } = context;
  const listingId = result.id;

  try {
    if (isEditing && originalListing) {
      await handleDeadlineChanges({
        originalListing,
        result,
        userId,
        listingId,
      });
    }

    await handleAgentJobQueuing(result);

    if (!isEditing) {
      await handleTelegramNotifications(result);
    }

    logger.info(
      `Listing ${isEditing ? 'Update' : 'Publish'} API Fully Successful with ID: ${listingId}`,
    );
  } catch (error) {
    logger.error(
      `Error in post-save operations for listing ${listingId}:`,
      error,
    );
  }
}

async function handleDeadlineChanges({
  originalListing,
  result,
  userId,
  listingId,
}: {
  originalListing: ListingWithSponsor;
  result: BountiesModel;
  userId: string;
  listingId: string;
}) {
  const deadlineChanged =
    originalListing.deadline?.toString() !== result.deadline?.toString();

  if (!deadlineChanged) return;

  logger.info('Deadline has been changed', {
    id: listingId,
    previousDeadline: originalListing.deadline,
    newDeadline: result.deadline,
  });

  if (!result.isPublished) return;

  try {
    const dayjsDeadline = dayjs(result.deadline);

    logger.debug(
      `Creating comment for deadline extension for listing ID: ${result.id}`,
      {
        id: listingId,
        deadlineChanged,
        isPublished: result.isPublished,
      },
    );

    await prisma.comment.create({
      data: {
        message: `The deadline for this listing has been updated to ${dayjsDeadline.format('h:mm A, MMMM D, YYYY (UTC)')}`,
        refId: result.id,
        refType: 'BOUNTY',
        authorId: userId,
        type: 'DEADLINE_EXTENSION',
      },
    });

    logger.debug(
      `Comment Created for deadline extension for listing ID: ${result.id}`,
      { id: result.id },
    );

    logger.debug(`Sending email notification for deadline extension`, {
      id: listingId,
    });

    await queueEmail({
      type: 'deadlineExtended',
      id: listingId,
      triggeredBy: userId,
    });

    logger.debug(`Sent email notification for deadline extension`, {
      id: listingId,
    });
  } catch (err) {
    logger.error('Error handling deadline change:', {
      id: listingId,
      error: err,
    });
  }
}

async function handleAgentJobQueuing(result: BountiesModel) {
  if (result.type !== 'project' && result.type !== 'bounty') return;

  const agentType =
    result.type === 'project'
      ? 'generateContextProject'
      : 'generateContextBounty';
  try {
    await queueAgent({
      type: agentType,
      id: result.id,
    });

    logger.info(
      `Successfully queued agent job for ${agentType} with id ${result.id}`,
    );
    console.log(
      `Successfully queued agent job for ${agentType} with id ${result.id}`,
    );
  } catch (err) {
    logger.error(
      `Failed to queue agent job for ${agentType} with id ${result.id}`,
      err,
    );
    console.log(
      `Failed to queue agent job for ${agentType} with id ${result.id}`,
    );
  }
}

async function handleTelegramNotifications(result: BountiesModel) {
  try {
    await queueEmail({
      type: 'telegramNewListing',
      id: result.id,
      triggeredBy: 'system',
      delay: 3 * 60 * 60 * 1000,
    });

    logger.info(
      `Successfully queued telegram notification for listing ${result.id}`,
    );
    console.log(
      `Successfully queued telegram notification for listing ${result.id}`,
    );
  } catch (err) {
    logger.error(
      `Error in telegram notifications for listing ${result.id}`,
      err,
    );
  }
}
