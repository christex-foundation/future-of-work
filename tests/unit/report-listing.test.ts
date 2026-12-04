import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
}));

vi.mock('@/prisma', () => ({
  prisma: {
    report: {
      create: mocks.create,
    },
  },
}));

vi.mock('axios', () => ({
  default: {
    post: vi.fn(),
    get: vi.fn(),
    create: vi.fn(),
  },
}));

import axios from 'axios';

import { POST } from '@/app/api/report-listing/route';

const validBody = {
  listingTitle: 'A listing',
  listingUrl: 'https://example.com/earn/listing/a-listing',
  reasonTitle: 'Spam',
  userEmail: 'ada@example.com',
  reasonSubtext: 'Copied work',
};

describe('POST /api/report-listing', () => {
  beforeEach(() => {
    mocks.create.mockReset();
    mocks.create.mockResolvedValue({ id: 'report-1' });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response());
  });

  it('stores one LISTING report and makes no network call', async () => {
    const response = await POST(
      new NextRequest('http://localhost/api/report-listing', {
        method: 'POST',
        body: JSON.stringify(validBody),
      }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      message: 'Report notification sent successfully.',
    });
    expect(mocks.create).toHaveBeenCalledTimes(1);
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          kind: 'LISTING',
          reporterEmail: 'ada@example.com',
          listingTitle: 'A listing',
          listingUrl: 'https://example.com/earn/listing/a-listing',
          reason: 'Spam',
          details: 'Copied work',
          userId: null,
        }),
      }),
    );
    expect(axios.post).not.toHaveBeenCalled();
    expect(axios.get).not.toHaveBeenCalled();
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('returns 400 for an invalid payload', async () => {
    const response = await POST(
      new NextRequest('http://localhost/api/report-listing', {
        method: 'POST',
        body: JSON.stringify({ listingTitle: '' }),
      }),
    );

    expect(response.status).toBe(400);
    expect(mocks.create).not.toHaveBeenCalled();
  });
});
