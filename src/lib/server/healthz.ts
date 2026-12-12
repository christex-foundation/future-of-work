// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { pingDatabase } from '@/lib/server/data/health';
import { withServerTiming } from '@/lib/server-timing';
import { PUBLIC_ROUTES } from '@/lib/server/public-routes';

export const HEALTHZ_PATH = '/healthz';
if (!PUBLIC_ROUTES.has(HEALTHZ_PATH)) {
  throw new Error(`${HEALTHZ_PATH} must stay on the public-route list`);
}

const DATABASE_CHECK_MS = 1_000;

/**
 * Full commit SHA for the running build. Vercel sets
 * `VERCEL_GIT_COMMIT_SHA`. `GIT_COMMIT_SHA` is the same value inlined at
 * build without truncation. `GIT_SHA` is the 12-character fallback.
 */
const deployedCommitSha = (): string =>
  process.env.VERCEL_GIT_COMMIT_SHA?.trim() ||
  process.env.GIT_COMMIT_SHA?.trim() ||
  process.env.GIT_SHA?.trim() ||
  'unknown';

/**
 * Process and database liveness. No auth. No config in the body.
 * 200 when `SELECT 1` returns within {@link DATABASE_CHECK_MS}.
 * 503 when the check fails.
 */
async function getHealthz(): Promise<Response> {
  const headers = {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json',
  };
  const version = deployedCommitSha();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error('database check timed out'));
      }, DATABASE_CHECK_MS);
    });
    await Promise.race([pingDatabase(), timeout]);
    return new Response(JSON.stringify({ status: 'ok', version }), {
      status: 200,
      headers,
    });
  } catch {
    return new Response(JSON.stringify({ status: 'error', version }), {
      status: 503,
      headers,
    });
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

export async function GET(): Promise<Response> {
  return withServerTiming(getHealthz)();
}
