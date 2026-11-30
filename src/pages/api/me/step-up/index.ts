import { type NextApiRequest, type NextApiResponse } from 'next';

import {
  getStepUpCookieSecret,
  issueStepUpCookie,
  requestIsHttps,
  requirePrivilegedUser,
  systemClock,
  verifyEmailStepUp,
} from '@/sldtp/auth';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).end();
    return;
  }

  const access = await requirePrivilegedUser(req, ['ADMIN', 'HUB_MANAGER']);
  if (!access.ok) {
    res.status(access.status).json(access.body);
    return;
  }

  const code = readCode(req.body);
  if (code === null) {
    res.status(400).json({ error: 'missing_code' });
    return;
  }

  getStepUpCookieSecret();

  const result = await verifyEmailStepUp(access.session, code);
  if (!result.ok) {
    if (result.code === 'invalid_code') {
      res.status(400).json({ error: 'invalid_code' });
      return;
    }
    res.status(502).json({ error: 'privy_error' });
    return;
  }

  res.setHeader(
    'Set-Cookie',
    issueStepUpCookie(access.session, requestIsHttps(req), systemClock),
  );
  res.status(200).json({ ok: true });
}

function readCode(body: unknown): string | null {
  if (typeof body !== 'object' || body === null || !('code' in body)) {
    return null;
  }
  if (typeof body.code !== 'string') {
    return null;
  }
  const code = body.code.trim();
  if (code.length === 0) {
    return null;
  }
  return code;
}
