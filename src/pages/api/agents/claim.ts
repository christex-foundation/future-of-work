import { createHash } from 'crypto';
import type { NextApiResponse } from 'next';
import { z } from 'zod';

import { clientIp } from '@/lib/client-ip';
import logger from '@/lib/server/log';
import {
  RATE_LIMIT_UNAVAILABLE,
  RedisUnavailableError,
} from '@/lib/rate-limit-unavailable';
import { agentClaimRateLimiter } from '@/lib/ratelimit';
import { checkAndApplyRateLimitPages } from '@/lib/rateLimiterService';
import { LockNotAcquiredError, withRedisLock } from '@/lib/with-redis-lock';
import { prisma } from '@/prisma';
import { safeStringify } from '@/utils/safeStringify';

import { type NextApiRequestWithUser } from '@/features/auth/types';
import { withAuth } from '@/features/auth/utils/withAuth';
import { createPayment } from '@/features/listings/utils/createPayment';

const schema = z.object({
  claimCode: z.string().min(4).max(64),
});

function hashClaimCode(code: string): string {
  return createHash('sha256').update(code).digest('hex');
}

function getRequestIp(req: NextApiRequestWithUser): string {
  return clientIp({
    headers: req.headers,
    socketAddress: req.socket.remoteAddress,
  });
}

async function handler(req: NextApiRequestWithUser, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const userId = req.userId;
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const ip = getRequestIp(req);
  const rateLimitAllowed = await checkAndApplyRateLimitPages({
    limiter: agentClaimRateLimiter,
    identifier: `${userId}:${ip}`,
    routeName: 'agent_claim',
    res,
  });
  if (!rateLimitAllowed) return;

  try {
    const { claimCode } = schema.parse(req.body);
    const normalized = claimCode.trim().toUpperCase();
    const claimCodeHash = hashClaimCode(normalized);

    const claimant = await prisma.user.findUnique({
      where: { id: userId },
      select: { isTalentFilled: true, isKYCVerified: true },
    });

    if (!claimant) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (!claimant.isTalentFilled) {
      return res.status(403).json({
        error: 'Complete your talent profile before claiming an agent',
      });
    }

    const agent = await prisma.agent.findUnique({
      where: { claimCodeHash },
      select: {
        id: true,
        userId: true,
        claimedByUserId: true,
        status: true,
        user: { select: { username: true } },
      },
    });

    if (!agent || agent.status !== 'ACTIVE') {
      return res.status(404).json({ error: 'Invalid claim code' });
    }

    if (agent.claimedByUserId && agent.claimedByUserId !== userId) {
      return res.status(409).json({ error: 'Agent already claimed' });
    }

    const outcome = await prisma.$transaction(async (tx) => {
      const claimed = await tx.agent.updateMany({
        where: {
          id: agent.id,
          claimedByUserId: null,
        },
        data: {
          claimedByUserId: userId,
          claimedAt: new Date(),
        },
      });

      if (claimed.count === 0) {
        return { status: 'conflict' as const };
      }

      const updatedSubmissions = await tx.submission.updateMany({
        where: {
          agentId: agent.id,
          userId: agent.userId,
        },
        data: {
          userId,
        },
      });

      return {
        status: 'claimed' as const,
        linkedSubmissions: updatedSubmissions.count,
      };
    });

    if (outcome.status === 'conflict') {
      return res.status(409).json({ error: 'Agent already claimed' });
    }

    if (claimant.isKYCVerified) {
      try {
        await withRedisLock(
          `locks:create-payment:${userId}`,
          async () => {
            await createPayment({ userId });
          },
          { ttlSeconds: 300 },
        );
      } catch (paymentSyncError) {
        if (paymentSyncError instanceof RedisUnavailableError) {
          return res.status(503).json(RATE_LIMIT_UNAVAILABLE);
        }
        if (paymentSyncError instanceof LockNotAcquiredError) {
          logger.warn(
            `[AgentClaim] Payment sync already in progress for user ${userId}`,
          );
        } else {
          logger.error(
            `[AgentClaim] Post-claim payment sync failed for user ${userId}: ${safeStringify(paymentSyncError)}`,
          );
        }
      }
    }

    return res.status(200).json({
      agentId: agent.id,
      claimedByUserId: userId,
      linkedSubmissions: outcome.linkedSubmissions,
      agentUsername: agent.user.username,
    });
  } catch (error: any) {
    logger.error('[AgentClaim] Failed to claim agent', safeStringify(error));

    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.flatten() });
    }

    return res.status(500).json({ error: 'Internal Server Error' });
  }
}

export default withAuth(handler);
