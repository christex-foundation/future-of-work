import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const DATABASE_CHECK_MS = 1_000;

/**
 * Process and database liveness. No auth. No config in the body.
 * 200 when `SELECT 1` returns within {@link DATABASE_CHECK_MS}.
 * 503 when the check fails.
 */
export async function GET(): Promise<NextResponse> {
  const headers = { 'Cache-Control': 'no-store' };
  const version = process.env.GIT_SHA ?? 'unknown';
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const { prisma } = await import('@/prisma');
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error('database check timed out'));
      }, DATABASE_CHECK_MS);
    });
    await Promise.race([prisma.$queryRaw`SELECT 1`, timeout]);
    return NextResponse.json(
      { status: 'ok', version },
      { status: 200, headers },
    );
  } catch {
    return NextResponse.json(
      { status: 'error', version },
      { status: 503, headers },
    );
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}
