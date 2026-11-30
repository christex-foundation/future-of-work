import { type NextApiRequest } from 'next';
import { type NextApiRequestCookies } from 'next/dist/server/api-utils';
import { type IncomingMessage } from 'node:http';

import { privy } from '@/lib/privy';

import { type PrivySession } from './types';

type SessionRequest =
  | NextApiRequest
  | (IncomingMessage & { readonly cookies: NextApiRequestCookies });

export async function getVerifiedPrivySession(
  req: SessionRequest,
): Promise<PrivySession | null> {
  try {
    const header = req.headers.authorization;
    let accessToken = header?.replace('Bearer ', '');
    if (accessToken === undefined || accessToken.length === 0) {
      accessToken = req.cookies['privy-token'];
    }
    if (accessToken === undefined || accessToken.length === 0) {
      return null;
    }

    const verifiedClaims = await privy
      .utils()
      .auth()
      .verifyAuthToken(accessToken);
    return {
      userId: verifiedClaims.user_id,
      sessionId: verifiedClaims.session_id,
      expiration: verifiedClaims.expiration,
      accessToken,
    };
  } catch {
    return null;
  }
}
