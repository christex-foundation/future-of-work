import { Queue } from 'bullmq';
import Redis from 'ioredis';

import logger from '@/lib/server/log';

type AgentActionType =
  | 'autoReviewGrantApplication'
  | 'generateContextProject'
  | 'autoReviewProjectApplication'
  | 'generateContextBounty';

interface AgentNotificationParams {
  type: AgentActionType;
  id: string;
  userId?: string;
  otherInfo?: any;
}

let agentQueue: Queue | undefined;

function getAgentQueue(): Queue {
  const url = process.env.AGENT_REDIS_URL;
  if (url === undefined || url.length === 0) {
    throw new Error('AGENT_REDIS_URL is unset');
  }
  if (agentQueue === undefined) {
    const connection = new Redis(url, { maxRetriesPerRequest: null });
    agentQueue = new Queue('agentLogicQueue', { connection });
  }
  return agentQueue;
}

export async function queueAgent({
  type,
  id,
  userId,
  otherInfo,
}: AgentNotificationParams): Promise<void> {
  if (
    process.env.AGENT_REDIS_URL === undefined ||
    process.env.AGENT_REDIS_URL.length === 0
  ) {
    logger.warn(`Skipping agent job: type=${type}, id=${id}`);
    return;
  }

  try {
    const job = await getAgentQueue().add(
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
      },
    );

    console.log(
      `Agent notification queued successfully: jobId=${job.id}, type=${type}, id=${id}`,
    );
    logger.info(
      `Agent notification queued successfully: jobId=${job.id}, type=${type}, id=${id}`,
    );

    return;
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    const errorStack = error instanceof Error ? error.stack : undefined;

    logger.error({
      message: `Failed to queue agent job : type=${type}, id=${id}`,
      error: errorMessage,
      stack: errorStack,
      metadata: { type, id },
    });

    throw new Error(`Failed to queue agent job: ${errorMessage}`);
  }
}
