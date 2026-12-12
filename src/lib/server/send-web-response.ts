// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { NextApiResponse } from 'next';

const SKIP_HEADERS = new Set(['content-length', 'transfer-encoding']);

/**
 * Copies a Web {@link Response} onto a Pages Router `res`.
 */
export async function sendWebResponse(
  res: NextApiResponse,
  response: Response,
): Promise<void> {
  res.status(response.status);
  response.headers.forEach((value, key) => {
    if (SKIP_HEADERS.has(key.toLowerCase())) {
      return;
    }
    res.setHeader(key, value);
  });
  const body = Buffer.from(await response.arrayBuffer());
  res.send(body);
}
