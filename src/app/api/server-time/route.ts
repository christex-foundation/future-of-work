import type { NextRequest } from 'next/server';

import { withServerTiming } from '@/lib/server-timing';
import logger from '@/lib/server/log';
import { PUBLIC_ROUTES } from '@/lib/server/public-routes';

export const runtime = 'nodejs';

const SERVER_TIME_PATH = '/api/server-time';
if (!PUBLIC_ROUTES.has(SERVER_TIME_PATH)) {
  throw new Error(`${SERVER_TIME_PATH} must stay on the public-route list`);
}

async function getServerTime(_request: NextRequest): Promise<Response> {
  if (process.env.IS_LOCAL === 'true') {
    try {
      const response = await fetch('https://httpbin.org/get', {
        method: 'HEAD',
        headers: {
          Accept: 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error('Failed to fetch external time');
      }

      const dateHeader = response.headers.get('date');
      if (!dateHeader) {
        throw new Error('No date header in response');
      }

      const externalTime = new Date(dateHeader).getTime();

      return Response.json({
        timestamp: externalTime,
        iso: new Date(externalTime).toISOString(),
        timezone: 'UTC',
      });
    } catch (error) {
      logger.error(
        'External time service failed, falling back to system time:',
        error,
      );
      return Response.json({
        timestamp: Date.now(),
        iso: new Date().toISOString(),
        timezone: process.env.TZ || 'UTC',
      });
    }
  } else {
    return Response.json({
      timestamp: Date.now(),
      iso: new Date().toISOString(),
      timezone: process.env.TZ || 'UTC',
    });
  }
}

export async function GET(request: NextRequest): Promise<Response> {
  return withServerTiming(getServerTime)(request);
}
