// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { NextApiRequest, NextApiResponse } from 'next';
import { z } from 'zod';

import { setPersonalCacheControl } from '@/lib/cache-control';
import {
  consumeStepUpVerifyLimit,
  getStepUpCookieSecret,
  issueStepUpCookie,
  requirePrivilegedUser,
  systemClock,
  verifyEmailStepUp,
} from '@/sldtp/auth';

const BodySchema = z.object({
  code: z.string().regex(/^\d{6}$/),
});

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
): Promise<void> {
  setPersonalCacheControl(res);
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

  const parsed = BodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'missing_code' });
    return;
  }
  const code = parsed.data.code;

  getStepUpCookieSecret();

  const limit = await consumeStepUpVerifyLimit(access.session.userId);
  if (!limit.success) {
    res.status(429).json({ error: 'rate_limited' });
    return;
  }

  const result = await verifyEmailStepUp(access.session, code);
  if (!result.ok) {
    if (result.code === 'invalid_code') {
      res.status(400).json({ error: 'invalid_code' });
      return;
    }
    res.status(502).json({ error: 'privy_error' });
    return;
  }

  res.setHeader('Set-Cookie', issueStepUpCookie(access.session, systemClock));
  res.status(200).json({ ok: true });
}
