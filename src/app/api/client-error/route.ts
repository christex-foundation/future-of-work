// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';

import { PERSONAL_CACHE_CONTROL } from '@/lib/cache-control';
import { clientIp } from '@/lib/client-ip';
import {
  CLIENT_ERROR_KINDS,
  CLIENT_ERROR_MAX_BYTES,
  CLIENT_ERROR_MESSAGE_MAX,
  CLIENT_ERROR_NAME_MAX,
  CLIENT_ERROR_PATH,
  CLIENT_ERROR_STACK_MAX,
} from '@/lib/client-error-report';
import { getSiteUrl } from '@/lib/env';
import { clientErrorRateLimiter } from '@/lib/ratelimit';
import { checkAndApplyRateLimitApp } from '@/lib/rateLimiterService';
import logger, { maskLogString } from '@/lib/server/log';
import { PUBLIC_ROUTES } from '@/lib/server/public-routes';

if (!PUBLIC_ROUTES.has(CLIENT_ERROR_PATH)) {
  throw new Error(`${CLIENT_ERROR_PATH} must stay on the public-route list`);
}

const NO_STORE = { 'Cache-Control': PERSONAL_CACHE_CONTROL } as const;

const clientErrorSchema = z.object({
  kind: z.enum(CLIENT_ERROR_KINDS),
  name: z.string().trim().max(CLIENT_ERROR_NAME_MAX).optional(),
  message: z.string().trim().min(1).max(CLIENT_ERROR_MESSAGE_MAX),
  stack: z.string().max(CLIENT_ERROR_STACK_MAX).optional(),
});

function empty(status: number): NextResponse {
  return new NextResponse(null, { status, headers: NO_STORE });
}

function jsonError(status: number, error: string): NextResponse {
  return NextResponse.json({ error }, { status, headers: NO_STORE });
}

function requestIp(request: NextRequest): string {
  return clientIp({
    headers: request.headers,
    socketAddress: undefined,
  });
}

function isJsonOrText(request: NextRequest): boolean {
  const raw = request.headers.get('content-type');
  if (raw === null) {
    return false;
  }
  const mediaType = raw.split(';', 1)[0]?.trim().toLowerCase();
  return mediaType === 'application/json' || mediaType === 'text/plain';
}

function siteOrigin(): string {
  return new URL(getSiteUrl()).origin;
}

function isCrossSiteRequest(request: NextRequest): boolean {
  const fetchSite = request.headers.get('sec-fetch-site');
  if (fetchSite !== null) {
    const site = fetchSite.trim().toLowerCase();
    if (site !== 'same-origin' && site !== 'none') {
      return true;
    }
  }
  const origin = request.headers.get('origin');
  if (origin === null) {
    return false;
  }
  try {
    return new URL(origin).origin !== siteOrigin();
  } catch {
    return true;
  }
}

function declaredContentLength(request: NextRequest): number | undefined {
  const raw = request.headers.get('content-length');
  if (raw === null) {
    return undefined;
  }
  const trimmed = raw.trim();
  if (!/^[0-9]+$/.test(trimmed)) {
    return undefined;
  }
  return Number(trimmed);
}

function concatBytes(chunks: readonly Uint8Array[], total: number): Uint8Array {
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

type CappedBody =
  | { readonly ok: true; readonly bytes: Uint8Array }
  | { readonly ok: false };

async function readCappedBody(request: NextRequest): Promise<CappedBody> {
  const declared = declaredContentLength(request);
  if (declared === undefined || declared > CLIENT_ERROR_MAX_BYTES) {
    return { ok: false };
  }

  const source = request.body;
  if (source === null) {
    return declared === 0
      ? { ok: true, bytes: new Uint8Array(0) }
      : { ok: false };
  }

  const reader = source.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      if (value === undefined) {
        continue;
      }
      if (received + value.byteLength > CLIENT_ERROR_MAX_BYTES) {
        await reader.cancel();
        return { ok: false };
      }
      received += value.byteLength;
      chunks.push(value);
    }
  } catch {
    await reader.cancel().catch(() => undefined);
    throw new Error('Invalid request');
  }

  return { ok: true, bytes: concatBytes(chunks, received) };
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  if (isCrossSiteRequest(request)) {
    return jsonError(403, 'Forbidden');
  }

  const ipLimit = await checkAndApplyRateLimitApp({
    limiter: clientErrorRateLimiter,
    identifier: `ip:${requestIp(request)}`,
    routeName: 'client_error',
  });
  if (ipLimit) {
    ipLimit.headers.set('Cache-Control', PERSONAL_CACHE_CONTROL);
    return ipLimit;
  }

  if (!isJsonOrText(request)) {
    return jsonError(415, 'Unsupported Media Type');
  }

  let bytes: Uint8Array;
  try {
    const capped = await readCappedBody(request);
    if (!capped.ok) {
      return jsonError(413, 'Payload too large');
    }
    bytes = capped.bytes;
  } catch {
    return jsonError(400, 'Invalid request');
  }

  let raw: string;
  try {
    raw = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return jsonError(400, 'Invalid request');
  }

  let body: unknown;
  try {
    body = JSON.parse(raw) as unknown;
  } catch {
    return jsonError(400, 'Invalid request');
  }

  const parsed = clientErrorSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, 'Invalid request');
  }

  const payload = parsed.data;
  logger.error(maskLogString(payload.message), {
    kind: payload.kind,
    name: payload.name ?? 'Error',
  });
  return empty(204);
}
