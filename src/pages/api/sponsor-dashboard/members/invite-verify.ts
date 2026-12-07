import { type NextApiRequest, type NextApiResponse } from 'next';

import { clientIp } from '@/lib/client-ip';
import { inviteVerifyRateLimiter } from '@/lib/ratelimit';
import { checkAndApplyRateLimitPages } from '@/lib/rateLimiterService';
import logger from '@/lib/server/log';
// nosemgrep: christex.scs.rule1.no-db-in-routes -- ADR-0028 data layer
import { prisma } from '@/prisma';

const INVITE_ERROR = { error: 'Invalid or expired invitation' } as const;

function queryString(value: string | string[] | undefined): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const allowed = await checkAndApplyRateLimitPages({
    limiter: inviteVerifyRateLimiter,
    identifier: clientIp({
      headers: req.headers,
      socketAddress: req.socket.remoteAddress,
    }),
    routeName: 'invite_verify',
    res,
  });
  if (!allowed) return;

  const token = queryString(req.query.token);
  const email = queryString(req.query.email);

  if (!token) {
    return res.status(400).json({ error: 'Invalid token' });
  }

  try {
    const invite = await prisma.userInvites.findUnique({
      where: { token },
      include: {
        sender: true,
        sponsor: true,
      },
    });

    const emailMismatch =
      email !== undefined &&
      invite !== null &&
      invite.email.toLowerCase() !== email.toLowerCase();

    if (!invite || invite.expires < new Date() || emailMismatch) {
      return res.status(404).json(INVITE_ERROR);
    }

    res.status(200).json({
      sponsorName: invite.sponsor.name,
      senderName: `${invite.sender.firstName} ${invite.sender.lastName}`,
      memberType: invite.memberType,
      sponsorLogo: invite.sponsor.logo,
      invitedEmail: invite.email,
    });
  } catch (error) {
    logger.error('Error verifying invite:', error);
    res
      .status(500)
      .json({ error: 'An error occurred while verifying the invitation' });
  }
}
