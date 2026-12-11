// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { NextApiRequest, NextApiResponse } from 'next';
import { z } from 'zod';

import { setPersonalCacheControl } from '@/lib/cache-control';
import { buildStepUpClearCookieHeader } from '@/sldtp/auth';

const BodySchema = z.object({});

export default function handler(
  req: NextApiRequest,
  res: NextApiResponse,
): void {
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
  res.setHeader('Set-Cookie', buildStepUpClearCookieHeader());
  res.status(204).end();
}
