import { NextRequest } from 'next/server';
import { describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.VERCEL;
});

vi.mock('@/lib/privy', () => ({
  getPrivy: () => ({}),
}));

vi.mock('@/prisma', () => ({
  prisma: {},
}));

import { POST as createSignedTransaction } from '@/app/api/wallet/create-signed-transaction/route';
import { FEATURE_DISABLED } from '@/lib/post-launch-feature';

describe('disabled wallet signing route', () => {
  it('returns 503 feature_disabled from the signed-transaction handler', async () => {
    const response = await createSignedTransaction(
      new NextRequest('http://localhost/api', { method: 'POST' }),
    );
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual(FEATURE_DISABLED);
  });
});
