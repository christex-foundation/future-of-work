// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { IncomingMessage } from 'node:http';
import type { NextApiRequest } from 'next';
import type { NextApiRequestCookies } from 'next/dist/server/api-utils';

import { privy } from '@/lib/privy';

import type { PrivySession } from './types';

export type SessionRequest =
  | NextApiRequest
  | (IncomingMessage & { readonly cookies: NextApiRequestCookies });

export async function getVerifiedPrivySession(
  req: SessionRequest,
): Promise<PrivySession | null> {
  try {
    const accessToken = readAccessToken(req);
    if (accessToken === null) {
      return null;
    }

    const verifiedClaims: unknown = await privy
      .utils()
      .auth()
      .verifyAuthToken(accessToken);
    return readPrivySession(accessToken, verifiedClaims);
  } catch {
    return null;
  }
}

function readAccessToken(req: SessionRequest): string | null {
  const header = req.headers.authorization;
  const fromHeader = firstHeader(header);
  if (fromHeader !== undefined) {
    const trimmed = fromHeader.replace(/^Bearer\s+/i, '').trim();
    if (trimmed.length > 0) {
      return trimmed;
    }
  }
  const cookie = req.cookies['privy-token'];
  if (typeof cookie === 'string' && cookie.trim().length > 0) {
    return cookie.trim();
  }
  return null;
}

function firstHeader(
  value: string | readonly string[] | undefined,
): string | undefined {
  if (typeof value === 'string') {
    return value;
  }
  if (Array.isArray(value)) {
    return value[0];
  }
  return undefined;
}

function readPrivySession(
  accessToken: string,
  claims: unknown,
): PrivySession | null {
  if (typeof claims !== 'object' || claims === null) {
    return null;
  }
  const record = claims as Record<string, unknown>;
  const userId =
    readNonEmptyString(record.user_id) ?? readNonEmptyString(record.sub);
  const sessionId =
    readNonEmptyString(record.session_id) ?? readNonEmptyString(record.sid);
  const expiration =
    readUnixSeconds(record.expiration) ?? readUnixSeconds(record.exp) ?? 0;
  if (userId === null || sessionId === null) {
    return null;
  }
  return { userId, sessionId, expiration, accessToken };
}

function readNonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  return trimmed;
}

function readUnixSeconds(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }
  return value;
}
