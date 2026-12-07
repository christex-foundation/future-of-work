import { NextResponse } from 'next/server';

import { getSiteUrl } from '@/lib/env';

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
