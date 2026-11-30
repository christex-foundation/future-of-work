import { type NextApiRequest, type NextApiResponse } from 'next';

import { buildStepUpClearCookieHeader, requestIsHttps } from '@/sldtp/auth';

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader(
    'Set-Cookie',
    buildStepUpClearCookieHeader(requestIsHttps(req)),
  );
  return res.status(204).end();
}
