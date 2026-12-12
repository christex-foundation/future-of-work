// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { afterEach, describe, expect, it } from 'vitest';

import { prisma } from '@/prisma';

import { runSeed } from '../../prisma/seed';
import {
  countScanViolations,
  evaluateScan,
} from '../../scripts/staging-checks.mjs';

const queryClient = {
  query: async (sql: string) => ({
    rows: await prisma.$queryRawUnsafe<readonly Record<string, unknown>[]>(sql),
  }),
};

describe('synthetic-data scan', () => {
  afterEach(() => {
    delete process.env.SEED_ALLOW;
  });

  const passesOnQaSeedAndFailsOnNonExampleEmail = async (): Promise<void> => {
    process.env.SEED_ALLOW = 'staging';
    await runSeed(prisma);

    const seeded = await countScanViolations(queryClient);
    expect(evaluateScan(seeded).status).toBe('pass');
    expect(seeded.some((row) => row.kind === 'present' && row.count >= 6)).toBe(
      true,
    );

    await prisma.user.update({
      where: { username: 'qa-talent-1' },
      data: { email: 'not-synthetic@gmail.com' },
    });
    const dirty = await countScanViolations(queryClient);
    const result = evaluateScan(dirty);
    expect(result.status).toBe('fail');
    expect(result.detail).toContain('user:1');
    expect(result.detail).not.toContain('gmail');
    expect(result.detail).not.toContain('qa-talent-1');
  };

  it(
    '[AC:A9] passes on the QA seed and fails when a non-example email is present',
    passesOnQaSeedAndFailsOnNonExampleEmail,
  );
  it(
    '[AC:G4] passes on the QA seed and fails when a non-example email is present',
    passesOnQaSeedAndFailsOnNonExampleEmail,
  );
});
