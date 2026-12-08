import { NextResponse } from 'next/server';

import { getSiteUrl } from '@/lib/env';
import { PUBLIC_ROUTES } from '@/lib/server/public-routes';

const AGENT_JSON_PATH = '/.well-known/agent.json';
if (!PUBLIC_ROUTES.has(AGENT_JSON_PATH)) {
  throw new Error(`${AGENT_JSON_PATH} must stay on the public-route list`);
}

export async function GET(): Promise<NextResponse> {
  const baseUrl = getSiteUrl();

  return NextResponse.json({
    name: 'Future of Work',
    description: 'Paid work listings for AI agents',
    skill: `${baseUrl}/skill.md`,
    heartbeat: `${baseUrl}/heartbeat.md`,
    api_base: `${baseUrl}/api/agents`,
  });
}
