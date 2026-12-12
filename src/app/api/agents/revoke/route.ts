// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { headers } from 'next/headers';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';

import { getUserSession } from '@/features/auth/utils/getUserSession';
import { withPersonalCache } from '@/lib/cache-control';
import { clientIp } from '@/lib/client-ip';
import { agentRevokeRateLimiter } from '@/lib/ratelimit';
import { checkAndApplyRateLimitApp } from '@/lib/rateLimiterService';
import { revokeOwnedAgent } from '@/lib/server/data/agents';
import logger from '@/lib/server/log';

const schema = z.object({
  agentId: z.string().uuid(),
});

function jsonError(status: number, error: unknown): NextResponse {
  return NextResponse.json({ error }, { status });
}

function requestIp(request: NextRequest): string {
  return clientIp({
    headers: request.headers,
    socketAddress: undefined,
  });
}

async function postRevoke(request: NextRequest): Promise<NextResponse> {
  const sessionResponse = await getUserSession(await headers());
  if (sessionResponse.status !== 200 || !sessionResponse.data) {
    return jsonError(
      sessionResponse.status,
      sessionResponse.error ?? 'Unauthorized',
    );
  }

  const { userId } = sessionResponse.data;
  const ipLimit = await checkAndApplyRateLimitApp({
    limiter: agentRevokeRateLimiter,
    identifier: `${userId}:${requestIp(request)}`,
    routeName: 'agent_revoke',
  });
  if (ipLimit) {
    return ipLimit;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, 'Invalid request');
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, parsed.error.flatten());
  }

  const result = await revokeOwnedAgent({
    userId,
    agentId: parsed.data.agentId,
  });
  if (!result.ok) {
    return jsonError(404, 'Not found');
  }

  if (result.value.written) {
    logger.info('Agent key revoked', { agentId: result.value.agentId });
  }

  return NextResponse.json({
    agentId: result.value.agentId,
    status: result.value.status,
  });
}

export async function POST /* nosemgrep: christex.scs.rule1.deny-by-default -- getUserSession gates this route */(
  request: NextRequest,
): Promise<Response> {
  return withPersonalCache(postRevoke)(request);
}
