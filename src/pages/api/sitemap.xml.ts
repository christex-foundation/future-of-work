// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { NextApiRequest, NextApiResponse } from 'next';

import { buildSitemapEntries, sitemapXml } from '@/lib/server/sitemap';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
): Promise<void> {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET']);
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }
  const body = sitemapXml(await buildSitemapEntries());
  res.setHeader('Content-Type', 'application/xml; charset=UTF-8');
  res.status(200).send(body);
}
