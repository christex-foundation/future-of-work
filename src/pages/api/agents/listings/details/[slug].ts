import type { NextApiResponse } from 'next';

import { internalErrorBody } from '@/lib/server/api-error';
import logger from '@/lib/server/log';
// nosemgrep: christex.scs.rule1.no-db-in-routes -- ADR-0028 data layer
import { prisma } from '@/prisma';
import { lower } from '@/utils/normalize';
import { convertDatesToISO, safeStringify } from '@/utils/safeStringify';

import { type NextApiRequestWithAgent } from '@/features/auth/types';
import { withAgentAuth } from '@/features/auth/utils/withAgentAuth';

async function getAgentListingDetailsBySlug(slug: string): Promise<any> {
  if (!slug) {
    throw new Error('Missing required query parameters: slug');
  }

  const result = await prisma.bounties.findFirst({
    where: {
      slug: lower(slug),
      isActive: true,
      agentAccess: { in: ['AGENT_ALLOWED', 'AGENT_ONLY'] },
      sponsor: {
        isVerified: true,
      },
    },
    include: {
      sponsor: {
        select: {
          name: true,
          logo: true,
          slug: true,
          entityName: true,
          isVerified: true,
          isCaution: true,
        },
      },
      poc: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          username: true,
          photo: true,
        },
      },
    },
  });

  return convertDatesToISO(result);
}

async function handler(req: NextApiRequestWithAgent, res: NextApiResponse) {
  const params = req.query;
  const slug = params.slug as string;

  logger.debug(`Request query: ${safeStringify(params)}`);

  if (!slug) {
    logger.warn('Missing required query parameters: slug');
    return res.status(400).json({
      error: 'Missing required query parameters: slug',
    });
  }

  try {
    const result = await getAgentListingDetailsBySlug(slug);

    if (!result) {
      logger.warn(`Bounty with slug=${slug} not found`);
      return res.status(404).json({
        message: `Bounty with slug=${slug} not found.`,
      });
    }

    logger.info(`Successfully fetched bounty details for slug=${slug}`);
    return res.status(200).json(result);
  } catch (error: any) {
    logger.error(
      `Error fetching bounty with slug=${slug}:`,
      safeStringify(error),
    );
    return res.status(500).json(internalErrorBody(error));
  }
}

export default withAgentAuth(handler);
