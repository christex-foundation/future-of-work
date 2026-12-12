import { createHash } from 'crypto';
import type { IncomingMessage } from 'http';
import type { NextApiRequest } from 'next';
import type { NextApiRequestCookies } from 'next/dist/server/api-utils';

import logger from '@/lib/server/log';
import { prisma } from '@/prisma';
import { safeStringify } from '@/utils/safeStringify';

type AgentSession = {
  agentId: string;
  userId: string;
  claimedByUserId: string | null;
};

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export async function getAgentSession(
  req:
    | NextApiRequest
    | (IncomingMessage & {
        cookies: NextApiRequestCookies;
      }),
): Promise<AgentSession | null> {
  try {
    const authHeader = req.headers?.authorization || '';
    const token = authHeader.replace('Bearer ', '').trim();

    if (!token) {
      logger.warn(
        'Unauthorized, Agent API key not found in authorization header',
      );
      return null;
    }

    const apiKeyHash = hashToken(token);

    const agent = await prisma.agent.findUnique({
      where: { apiKeyHash },
      select: { id: true, userId: true, claimedByUserId: true, status: true },
    });

    if (!agent) {
      logger.warn('Unauthorized, invalid agent credential');
      return null;
    }

    if (agent.status !== 'ACTIVE') {
      logger.warn('Unauthorized, inactive agent', { agentId: agent.id });
      return null;
    }

    return {
      agentId: agent.id,
      userId: agent.userId,
      claimedByUserId: agent.claimedByUserId,
    };
  } catch (error) {
    logger.error(
      'Unauthorized, Error verifying agent API key',
      safeStringify(error),
    );
    return null;
  }
}
