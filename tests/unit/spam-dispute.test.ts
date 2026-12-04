import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
});

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  userFindUnique: vi.fn(),
  creditFindFirst: vi.fn(),
  submissionFindFirst: vi.fn(),
  addCreditDispute: vi.fn(),
}));

vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
}));

vi.mock('@/features/auth/utils/getUserSession', () => ({
  getUserSession: async () => ({
    status: 200,
    error: null,
    data: { userId: 'user-1' },
  }),
}));

vi.mock('@/features/credits/utils/allocateCredits', () => ({
  addCreditDispute: mocks.addCreditDispute,
}));

vi.mock('@/prisma', () => ({
  prisma: {
    report: { create: mocks.create },
    user: { findUnique: mocks.userFindUnique },
    creditLedger: { findFirst: mocks.creditFindFirst },
    submission: { findFirst: mocks.submissionFindFirst },
  },
}));

vi.mock('axios', () => ({
  default: { post: vi.fn(), get: vi.fn(), create: vi.fn() },
}));

import axios from 'axios';

import { POST } from '@/app/api/spam-dispute/route';

describe('POST /api/spam-dispute', () => {
  beforeEach(() => {
    mocks.create.mockReset();
    mocks.userFindUnique.mockReset();
    mocks.creditFindFirst.mockReset();
    mocks.submissionFindFirst.mockReset();
    mocks.addCreditDispute.mockReset();
    mocks.userFindUnique.mockResolvedValue({
      id: 'user-1',
      email: 'ada@example.com',
    });
    mocks.creditFindFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        createdAt: new Date(),
      });
    mocks.submissionFindFirst.mockResolvedValue({
      listing: { title: 'A listing', slug: 'a-listing' },
    });
    mocks.create.mockResolvedValue({ id: 'report-1' });
    mocks.addCreditDispute.mockResolvedValue(undefined);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response());
  });

  it('stores a SPAM_DISPUTE report and then records the credit dispute', async () => {
    const response = await POST(
      new NextRequest('http://localhost/api/spam-dispute', {
        method: 'POST',
        body: JSON.stringify({
          description: 'This was not spam at all',
          listingType: 'bounty',
          submissionId: 'sub-1',
        }),
      }),
    );

    expect(response.status).toBe(200);
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          kind: 'SPAM_DISPUTE',
          reporterEmail: 'ada@example.com',
          userId: 'user-1',
          listingTitle: 'A listing',
          listingType: 'bounty',
          submissionId: 'sub-1',
          reason: null,
          details: 'This was not spam at all',
        }),
      }),
    );
    expect(mocks.addCreditDispute).toHaveBeenCalledWith(
      'user-1',
      'SPAM_DISPUTE',
      'sub-1',
    );
    expect(axios.post).not.toHaveBeenCalled();
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('returns 500 and does not record the credit dispute when the insert fails', async () => {
    mocks.create.mockRejectedValue(new Error('insert failed'));

    const response = await POST(
      new NextRequest('http://localhost/api/spam-dispute', {
        method: 'POST',
        body: JSON.stringify({
          description: 'This was not spam at all',
          listingType: 'bounty',
          submissionId: 'sub-1',
        }),
      }),
    );

    expect(response.status).toBe(500);
    expect(mocks.addCreditDispute).not.toHaveBeenCalled();
  });
});
