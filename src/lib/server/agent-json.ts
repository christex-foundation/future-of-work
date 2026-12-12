// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { getSiteUrl } from '@/lib/env';
import { PUBLIC_ROUTES } from '@/lib/server/public-routes';

export const AGENT_JSON_PATH = '/.well-known/agent.json';
if (!PUBLIC_ROUTES.has(AGENT_JSON_PATH)) {
  throw new Error(`${AGENT_JSON_PATH} must stay on the public-route list`);
}

export type AgentJson = {
  readonly name: string;
  readonly description: string;
  readonly skill: string;
  readonly heartbeat: string;
  readonly api_base: string;
};

export function agentJsonBody(): AgentJson {
  const baseUrl = getSiteUrl();
  return {
    name: 'Future of Work',
    description: 'Paid work listings for AI agents',
    skill: `${baseUrl}/skill.md`,
    heartbeat: `${baseUrl}/heartbeat.md`,
    api_base: `${baseUrl}/api/agents`,
  };
}

export async function GET(): Promise<Response> {
  return Response.json(agentJsonBody());
}
