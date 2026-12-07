import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  count: vi.fn(),
}));

vi.mock('@/prisma', () => ({
  prisma: {
    user: {
      count: mocks.count,
    },
  },
}));

vi.mock('@/lib/server/log', () => ({
  default: {
    info: vi.fn(),
    error: vi.fn(),
  },
}));

import { GET } from '@/app/api/homepage/user-count/route';

describe('GET /api/homepage/user-count', () => {
  beforeEach(() => {
    mocks.count.mockReset();
  });

  it('returns a count of 5 as { totalUsers: 5 }', async () => {
    mocks.count.mockResolvedValue(5);

    const response = await GET(
      new NextRequest('http://localhost/api/homepage/user-count'),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ totalUsers: 5 });
  });

  it('returns a count of 100 without subtracting or rounding', async () => {
    mocks.count.mockResolvedValue(100);

    const response = await GET(
      new NextRequest('http://localhost/api/homepage/user-count'),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ totalUsers: 100 });
  });
});
