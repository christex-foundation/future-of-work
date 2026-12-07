import { type NextApiHandler, type NextApiResponse } from 'next';

import { setPersonalCacheControl } from '@/lib/cache-control';
import { enterRequestId } from '@/lib/request-context';
import { requestIdFromNodeHeader } from '@/lib/request-id';
import logger from '@/lib/server/log';

import { type NextApiRequestWithAgent } from '../types';
import { getAgentSession } from './getAgentSession';

type Handler = (
  req: NextApiRequestWithAgent,
  res: NextApiResponse,
) => void | Promise<void>;

export const withAgentAuth = (handler: Handler): NextApiHandler => {
  return async (req: NextApiRequestWithAgent, res: NextApiResponse) => {
    enterRequestId(requestIdFromNodeHeader(req.headers['x-request-id']));
    setPersonalCacheControl(res);
    const session = await getAgentSession(req);

    if (!session) {
      logger.error('Unauthorized, Agent session not found');
      return res.status(401).json({ error: 'Unauthorized' });
    }

    req.agentId = session.agentId;
    req.userId = session.userId;
    req.claimedByUserId = session.claimedByUserId ?? undefined;

    return handler(req, res);
  };
};
