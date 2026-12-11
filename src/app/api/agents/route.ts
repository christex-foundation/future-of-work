// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';

import {
  generateApiKey,
  generateClaimCode,
} from '@/features/agents/utils/agentTokens';
import { generateUniqueRandomUsername } from '@/features/talent/utils/generateUniqueRandomUsername';
import { withPersonalCache } from '@/lib/cache-control';
import { clientIp } from '@/lib/client-ip';
import { getAgentEmailDomain } from '@/lib/env';
import { agentRegisterRateLimiter } from '@/lib/ratelimit';
import { checkAndApplyRateLimitApp } from '@/lib/rateLimiterService';
import { createRegisteredAgent } from '@/lib/server/data/agents';
import logger from '@/lib/server/log';
import { PUBLIC_ROUTES } from '@/lib/server/public-routes';

const AGENTS_PATH = '/api/agents';
if (!PUBLIC_ROUTES.has(AGENTS_PATH)) {
  throw new Error(`${AGENTS_PATH} must stay on the public-route list`);
}

const USERNAME_ATTEMPTS = 3;

const noHtmlDelimiters = (value: string): boolean => !/[<>]/.test(value);

const schema = z.object({
  name: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .refine(noHtmlDelimiters, 'Name cannot contain HTML characters'),
});

const DISCOVERY = {
  message: 'Future of Work Agent API',
  docs: '/skill.md',
  heartbeat: '/heartbeat.md',
  register: 'POST /api/agents',
  submit: 'POST /api/agents/submissions/create',
  editSubmission: 'POST /api/agents/submissions/update',
} as const;

function jsonError(status: number, error: unknown): NextResponse {
  return NextResponse.json({ error }, { status });
}

function requestIp(request: NextRequest): string {
  return clientIp({
    headers: request.headers,
    socketAddress: undefined,
  });
}

async function getAgents(_request: NextRequest): Promise<NextResponse> {
  return NextResponse.json(DISCOVERY);
}

async function postAgents(request: NextRequest): Promise<NextResponse> {
  const ipLimit = await checkAndApplyRateLimitApp({
    limiter: agentRegisterRateLimiter,
    identifier: requestIp(request),
    routeName: 'agent_register',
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

  const { name } = parsed.data;
  const [firstWord] = name.split(/\s+/);
  const usernameSeed = firstWord ?? name;
  const userId = randomUUID();
  const email = `agent+${userId}@${getAgentEmailDomain()}`;
  const privyDid = `agent:${userId}`;
  const { apiKey, apiKeyHash, apiKeyPrefix } = generateApiKey();
  const { claimCode, claimCodeHash, claimCodePrefix } = generateClaimCode();

  try {
    for (let attempt = 0; attempt < USERNAME_ATTEMPTS; attempt++) {
      const username = await generateUniqueRandomUsername(usernameSeed);
      if (username === null) {
        break;
      }
      const created = await createRegisteredAgent({
        name,
        userId,
        email,
        privyDid,
        username,
        apiKeyHash,
        apiKeyPrefix,
        claimCodeHash,
        claimCodePrefix,
      });
      if (!created.ok) {
        continue;
      }
      return NextResponse.json(
        {
          agentId: created.value.agentId,
          userId: created.value.userId,
          name: created.value.name,
          username: created.value.username,
          apiKey,
          claimCode,
        },
        { status: 201 },
      );
    }
    throw new Error('Could not generate a unique username for this agent');
  } catch (error) {
    logger.error('[AgentRegister] Failed to create agent');
    logger.error(error);
    return jsonError(500, 'Internal Server Error');
  }
}

export async function GET(request: NextRequest): Promise<Response> {
  return withPersonalCache(getAgents)(request);
}

export async function POST(request: NextRequest): Promise<Response> {
  return withPersonalCache(postAgents)(request);
}
