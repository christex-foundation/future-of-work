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

import { createReport } from '@/lib/server/data/reports';

describe('createReport', () => {
  beforeEach(() => {
    mocks.create.mockReset();
    mocks.create.mockResolvedValue({ id: 'report-1' });
  });

  it('writes the listing-report shape', async () => {
    const result = await createReport({
      kind: 'LISTING',
      reporterEmail: 'ada@example.com',
      userId: null,
      listingTitle: 'A listing',
      listingUrl: 'https://example.com/earn/listing/a-listing',
      listingType: null,
      submissionId: null,
      reason: 'Spam',
      details: 'Copied work',
    });

    expect(result).toEqual({ id: 'report-1' });
    expect(mocks.create).toHaveBeenCalledWith({
      data: {
        kind: 'LISTING',
        reporterEmail: 'ada@example.com',
        userId: null,
        listingTitle: 'A listing',
        listingUrl: 'https://example.com/earn/listing/a-listing',
        listingType: null,
        submissionId: null,
        reason: 'Spam',
        details: 'Copied work',
      },
      select: { id: true },
    });
  });
});
