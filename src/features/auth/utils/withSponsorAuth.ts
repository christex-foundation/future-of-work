import type { NextApiHandler, NextApiResponse } from 'next';

import { setPersonalCacheControl } from '@/lib/cache-control';
import { enterRequestId } from '@/lib/request-context';
import { requestIdFromNodeHeader } from '@/lib/request-id';
import logger from '@/lib/server/log';
import { prisma } from '@/prisma';

import type { NextApiRequestWithSponsor } from '../types';
import { getPrivyToken } from './getPrivyToken';
import { resolveSponsorAccess } from './resolve-sponsor-access';

type Handler = (
  req: NextApiRequestWithSponsor,
  res: NextApiResponse,
) => void | Promise<void>;

export const withSponsorAuth = (handler: Handler): NextApiHandler => {
  return async (req: NextApiRequestWithSponsor, res: NextApiResponse) => {
    enterRequestId(requestIdFromNodeHeader(req.headers['x-request-id']));
    setPersonalCacheControl(res);
    const privyDid = await getPrivyToken(req);

    if (!privyDid) {
      logger.error('Unauthorized, Privy Did not found');
      return res.status(401).json({ error: 'Unauthorized' });
    }

    try {
      logger.debug(`Fetching privyID: ${privyDid}`);
      const user = await prisma.user.findUnique({
        where: { privyDid },
        select: {
          currentSponsorId: true,
          role: true,
          id: true,
          isBlocked: true,
        },
      });

      const access = await resolveSponsorAccess(user);
      if (!access.ok) {
        if (access.reason === 'blocked') {
          logger.warn(`Blocked sponsor user attempted access: ${user?.id}`);
          return res.status(403).json({ error: 'User is blocked' });
        }
        logger.warn('User does not have a current sponsor or is unauthorized');
        return res
          .status(403)
          .json({ error: 'User does not have a current sponsor.' });
      }

      req.userId = access.userId;
      req.userSponsorId = access.userSponsorId;
      req.role = access.role;

      return handler(req, res);
    } catch (error) {
      logger.error('Error verifying user sponsor:', error);
      return res.status(500).json({ error: 'Internal Server Error' });
    }
  };
};
