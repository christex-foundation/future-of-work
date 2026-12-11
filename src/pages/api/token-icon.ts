import type { NextApiRequest, NextApiResponse } from 'next';

import {
  API_DEFAULT_CACHE_CONTROL,
  PUBLIC_API_CACHE_CONTROL,
} from '@/lib/cache-control';
import logger from '@/lib/server/log';
import { safeRemoteFetch } from '@/utils/safeRemoteFetch';
import { safeStringify } from '@/utils/safeStringify';

const MAX_ICON_SIZE_BYTES = 5 * 1024 * 1024;
const MAX_REDIRECTS = 4;
const UPSTREAM_FETCH_TIMEOUT_MS = 5000;

const RASTER_ICON_TYPES: ReadonlySet<string> = new Set([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/avif',
  'image/x-icon',
  'image/vnd.microsoft.icon',
]);

export function rasterIconContentType(header: string | null): string | null {
  const mediaType = header?.split(';')[0]?.trim().toLowerCase() ?? '';
  return RASTER_ICON_TYPES.has(mediaType) ? mediaType : null;
}

const ICON_ACCEPT =
  'image/avif,image/webp,image/png,image/jpeg,image/gif,image/*';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  // Errors must not inherit the allowlist public TTL. A 502 for one `url`
  // would otherwise sit on the CDN for a day. Function Cache-Control wins
  // over vercel.json on Vercel. Only 200 below is public.
  res.setHeader('Cache-Control', API_DEFAULT_CACHE_CONTROL);

  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET']);
    return res.status(405).end();
  }

  const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';

  let iconUrl: URL;
  try {
    iconUrl = new URL(rawUrl);
  } catch {
    return res.status(400).end();
  }

  if (!['https:', 'http:'].includes(iconUrl.protocol)) {
    return res.status(400).end();
  }

  try {
    const iconResponse = await safeRemoteFetch(iconUrl, {
      headers: { Accept: ICON_ACCEPT },
      maxRedirects: MAX_REDIRECTS,
      timeoutMs: UPSTREAM_FETCH_TIMEOUT_MS,
      maxResponseBytes: MAX_ICON_SIZE_BYTES,
    });

    if (!iconResponse.ok) {
      return res.status(404).end();
    }

    const contentType = rasterIconContentType(
      iconResponse.headers.get('content-type'),
    );
    if (!contentType) {
      return res.status(415).end();
    }

    const contentLength = Number(iconResponse.headers.get('content-length'));
    if (contentLength > MAX_ICON_SIZE_BYTES) {
      return res.status(413).end();
    }

    const icon = Buffer.from(await iconResponse.arrayBuffer());
    if (icon.byteLength > MAX_ICON_SIZE_BYTES) {
      return res.status(413).end();
    }

    res.setHeader('Cache-Control', PUBLIC_API_CACHE_CONTROL);
    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.status(200).send(icon);
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message === 'URL is not allowed' || message === 'Too many redirects') {
      return res.status(400).end();
    }
    if (message === 'Response is too large') {
      return res.status(413).end();
    }
    logger.error(`Failed to proxy token icon: ${safeStringify(error)}`);
    return res.status(502).end();
  }
}
