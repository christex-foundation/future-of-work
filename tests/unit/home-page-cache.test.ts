// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { GetServerSidePropsContext } from 'next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
});

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
  setHeader: vi.fn(),
}));

vi.mock('@/prisma', () => ({
  prisma: {
    bounties: {
      findMany: mocks.findMany,
    },
  },
}));

vi.mock('@/features/stfun/components/daybreak/DaybreakLanding', () => ({
  default: () => null,
}));

vi.mock('@/layouts/Meta', () => ({
  Meta: () => null,
}));

import { PUBLIC_HTML_CACHE_CONTROL } from '@/lib/cache-control';
import { getServerSideProps } from '@/pages/index';

function homeContext(): GetServerSidePropsContext {
  return {
    res: { setHeader: mocks.setHeader },
  } as unknown as GetServerSidePropsContext;
}

describe('GET /', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findMany.mockResolvedValue([]);
  });

  it('[AC:P12] getServerSideProps sets the public HTML Cache-Control', async () => {
    const result = await getServerSideProps(homeContext());

    expect(mocks.setHeader).toHaveBeenCalledWith(
      'Cache-Control',
      PUBLIC_HTML_CACHE_CONTROL,
    );
    expect(result).toEqual({ props: { bounties: [] } });
    expect(mocks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          isPrivate: false,
          isPublished: true,
        }),
      }),
    );
  });
});
