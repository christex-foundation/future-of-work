// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

/**
 * `SELECT 1` for `/healthz`. Dynamic import so a client load failure
 * is a 503 from the handler, not a boot crash.
 */
export async function pingDatabase(): Promise<void> {
  const { prisma } = await import('@/prisma');
  await prisma.$queryRaw`SELECT 1`;
}
