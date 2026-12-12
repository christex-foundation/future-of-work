// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { NextApiRequest } from 'next';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';

import { withPersonalCache } from '@/lib/cache-control';
import {
  consumeStepUpInitLimit,
  getStepUpCookieSecret,
  initEmailStepUp,
  requirePrivilegedUser,
} from '@/sldtp/auth';

const BodySchema = z.object({});

function json(status: number, body: unknown): NextResponse {
  return NextResponse.json(body, { status });
}

function asPrivilegedRequest(request: NextRequest): NextApiRequest {
  const authorization = request.headers.get('authorization');
  const privyToken = request.cookies.get('privy-token')?.value;
  return {
    headers: {
      authorization: authorization === null ? undefined : authorization,
    },
    cookies: privyToken === undefined ? {} : { 'privy-token': privyToken },
  } as NextApiRequest;
}

function objectOrEmpty(value: unknown): Record<string, never> {
  if (
    value === '' ||
    value === null ||
    typeof value !== 'object' ||
    Array.isArray(value)
  ) {
    return {};
  }
  return value as Record<string, never>;
}

async function optionalBody(request: NextRequest): Promise<unknown> {
  const text = await request.text();
  if (text.trim() === '') {
    return {};
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return {};
  }
}

async function postInit(request: NextRequest): Promise<NextResponse> {
  const access = await requirePrivilegedUser(asPrivilegedRequest(request), [
    'ADMIN',
    'HUB_MANAGER',
  ]);
  if (!access.ok) {
    return json(access.status, access.body);
  }

  const parsed = BodySchema.safeParse(
    objectOrEmpty(await optionalBody(request)),
  );
  if (!parsed.success) {
    return json(400, { error: 'invalid_request' });
  }

  getStepUpCookieSecret();

  const limit = await consumeStepUpInitLimit(access.session.userId);
  if (!limit.success) {
    return json(429, { error: 'rate_limited' });
  }

  const result = await initEmailStepUp(access.session);
  if (!result.ok) {
    if (result.code === 'no_login_email') {
      return json(400, { error: 'no_login_email' });
    }
    return json(502, { error: 'privy_error' });
  }

  return json(200, { ok: true });
}

export async function POST /* nosemgrep: christex.scs.rule1.deny-by-default -- requirePrivilegedUser gates this route */(
  request: NextRequest,
): Promise<Response> {
  return withPersonalCache(postInit)(request);
}
