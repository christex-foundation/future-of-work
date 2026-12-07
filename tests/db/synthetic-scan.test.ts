// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { Client } from 'pg';
import { afterEach, describe, expect, it } from 'vitest';

import { pgAdapterConfig } from '@/lib/server/pg-ssl';
import { prisma } from '@/prisma';

import { runSeed } from '../../prisma/seed';
import {
  countScanViolations,
  evaluateScan,
} from '../../scripts/staging-checks.mjs';

describe('synthetic-data scan', () => {
  afterEach(() => {
    delete process.env.SEED_ALLOW;
  });

  it('passes on the QA seed and fails when a non-example email is present', async () => {
    process.env.SEED_ALLOW = 'staging';
    await runSeed(prisma);

    const url = process.env.DATABASE_URL;
    expect(typeof url).toBe('string');
    const client = new Client(pgAdapterConfig(url));
    await client.connect();
    try {
      const seeded = await countScanViolations(client);
      expect(evaluateScan(seeded).status).toBe('pass');
      expect(
        seeded.some((row) => row.kind === 'present' && row.count >= 6),
      ).toBe(true);

      await client.query(
        `UPDATE "public"."user" SET email = 'not-synthetic@gmail.com' WHERE username = 'qa-talent-1'`,
      );
      const dirty = await countScanViolations(client);
      const result = evaluateScan(dirty);
      expect(result.status).toBe('fail');
      expect(result.detail).toContain('user:1');
      expect(result.detail).not.toContain('gmail');
      expect(result.detail).not.toContain('qa-talent-1');
    } finally {
      await client.end();
    }
  });
});
