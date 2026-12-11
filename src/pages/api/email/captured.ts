// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { NextApiRequest, NextApiResponse } from 'next';
import { z } from 'zod';

import { setPersonalCacheControl } from '@/lib/cache-control';
import {
  authorizeMailCaptureRead,
  extractMailLinks,
  MAIL_CAPTURE_HEADER,
  MAIL_CAPTURE_PATH,
} from '@/lib/mail-capture';
import { listCapturedMailByTo } from '@/lib/server/data/captured-mail';
import { PUBLIC_ROUTES } from '@/lib/server/public-routes';

if (!PUBLIC_ROUTES.has(MAIL_CAPTURE_PATH)) {
  throw new Error(`${MAIL_CAPTURE_PATH} must stay on the public-route list`);
}

const QuerySchema = z.object({
  to: z.string().trim().toLowerCase().email().max(320),
});

type CapturedMessage = {
  readonly id: string;
  readonly to: string;
  readonly subject: string;
  readonly body: string;
  readonly template: string;
  readonly links: readonly string[];
  readonly createdAt: string;
};

type SuccessBody = {
  readonly messages: readonly CapturedMessage[];
};

type ErrorBody = {
  readonly message: string;
};

function queryTo(req: NextApiRequest): unknown {
  const value = req.query.to;
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}

function notFound(res: NextApiResponse<ErrorBody>): void {
  res.status(404).json({ message: 'Not Found' });
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<SuccessBody | ErrorBody>,
): Promise<void> {
  setPersonalCacheControl(res);
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET']);
    res.status(405).json({ message: 'Method Not Allowed' });
    return;
  }
  if (!authorizeMailCaptureRead(req.headers[MAIL_CAPTURE_HEADER])) {
    notFound(res);
    return;
  }
  const parsed = QuerySchema.safeParse({ to: queryTo(req) });
  if (!parsed.success) {
    res.status(400).json({ message: 'Invalid to' });
    return;
  }
  const rows = await listCapturedMailByTo(parsed.data.to);
  res.status(200).json({
    messages: rows.map((row) => {
      const body = row.body ?? '';
      return {
        id: row.id,
        to: row.email,
        subject: row.subject,
        body,
        template: row.template ?? '',
        links: extractMailLinks(body),
        createdAt: row.createdAt.toISOString(),
      };
    }),
  });
}
