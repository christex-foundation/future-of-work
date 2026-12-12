// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  queryRaw: vi.fn(),
}));

vi.mock('@/prisma', () => ({
  prisma: {
    $queryRaw: mocks.queryRaw,
  },
}));

import { GET } from '@/lib/server/healthz';

const cacheControl = (response: Response): string | null =>
  response.headers.get('Cache-Control');

describe('GET /healthz', () => {
  beforeEach(() => {
    mocks.queryRaw.mockReset();
    vi.stubEnv('GIT_SHA', 'test-sha');
    vi.stubEnv('GIT_COMMIT_SHA', '');
    vi.stubEnv('VERCEL_GIT_COMMIT_SHA', '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('returns 200 when the database answers', async () => {
    mocks.queryRaw.mockResolvedValue([{ '?column?': 1 }]);

    const response = await GET();
    const body = (await response.json()) as { status: string };

    expect(response.status).toBe(200);
    expect(body.status).toBe('ok');
    expect(cacheControl(response)).toBe('no-store');
  });

  it('returns 503 when the database check fails', async () => {
    mocks.queryRaw.mockRejectedValue(new Error('database down'));

    const response = await GET();
    const body = (await response.json()) as { status: string };

    expect(response.status).toBe(503);
    expect(body.status).toBe('error');
    expect(cacheControl(response)).toBe('no-store');
  });

  it('returns 503 when the database check takes over 1 s', async () => {
    let resolveQuery: (value: unknown) => void = () => {};
    mocks.queryRaw.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveQuery = resolve;
        }),
    );

    const response = await GET();
    const body = (await response.json()) as { status: string };
    resolveQuery([{ '?column?': 1 }]);

    expect(response.status).toBe(503);
    expect(body.status).toBe('error');
    expect(cacheControl(response)).toBe('no-store');
  }, 4000);

  it('sends Cache-Control: no-store', async () => {
    mocks.queryRaw.mockResolvedValue([{ '?column?': 1 }]);

    const response = await GET();

    expect(cacheControl(response)).toBe('no-store');
  });

  it('[AC:H10] reports VERCEL_GIT_COMMIT_SHA as the 40-character version', async () => {
    const sha = '0123456789abcdef0123456789abcdef01234567';
    vi.stubEnv('VERCEL_GIT_COMMIT_SHA', sha);
    vi.stubEnv('GIT_COMMIT_SHA', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
    vi.stubEnv('GIT_SHA', 'bbbbbbbbbbbb');
    mocks.queryRaw.mockResolvedValue([{ '?column?': 1 }]);

    const response = await GET();
    const body = (await response.json()) as { version: string };

    expect(body.version).toBe(sha);
    expect(body.version).toMatch(/^[0-9a-f]{40}$/);
  });

  it('[AC:H10] falls back to GIT_COMMIT_SHA then GIT_SHA', async () => {
    const full = 'fedcba9876543210fedcba9876543210fedcba98';
    vi.stubEnv('VERCEL_GIT_COMMIT_SHA', '');
    vi.stubEnv('GIT_COMMIT_SHA', full);
    mocks.queryRaw.mockResolvedValue([{ '?column?': 1 }]);

    const withFull = await GET();
    expect(((await withFull.json()) as { version: string }).version).toBe(full);

    vi.stubEnv('GIT_COMMIT_SHA', '');
    const withShort = await GET();
    expect(((await withShort.json()) as { version: string }).version).toBe(
      'test-sha',
    );
  });

  it('[AC:P15] sends Server-Timing total;dur=<ms>', async () => {
    mocks.queryRaw.mockResolvedValue([{ '?column?': 1 }]);

    const response = await GET();

    expect(response.headers.get('Server-Timing')).toMatch(
      /^total;dur=\d+(\.\d+)?$/,
    );
  });
});
