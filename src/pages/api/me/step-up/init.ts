// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { NextApiRequest, NextApiResponse } from 'next';
import { z } from 'zod';

import { setPersonalCacheControl } from '@/lib/cache-control';
import {
  consumeStepUpInitLimit,
  getStepUpCookieSecret,
  initEmailStepUp,
  requirePrivilegedUser,
} from '@/sldtp/auth';

const BodySchema = z.object({});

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

  const parsed = BodySchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'invalid_request' });
    return;
  }

  const access = await requirePrivilegedUser(req, ['ADMIN', 'HUB_MANAGER']);
  if (!access.ok) {
    res.status(access.status).json(access.body);
    return;
  }

  getStepUpCookieSecret();

  const limit = await consumeStepUpInitLimit(access.session.userId);
  if (!limit.success) {
    res.status(429).json({ error: 'rate_limited' });
    return;
  }

  const result = await initEmailStepUp(access.session);
  if (!result.ok) {
    if (result.code === 'no_login_email') {
      res.status(400).json({ error: 'no_login_email' });
      return;
    }
    res.status(502).json({ error: 'privy_error' });
    return;
  }

  res.status(200).json({ ok: true });
}
