// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const send = vi.hoisted(() => vi.fn());
const findUnique = vi.hoisted(() => vi.fn());

vi.mock('@/prisma', () => ({
  prisma: {
    user: {
      findUnique,
    },
  },
}));

vi.mock('@/features/emails/utils/resend', () => ({
  sendEmail: send,
  isLiveEmailEnabled: (): boolean =>
    process.env.APP_ENV?.trim() === 'production',
}));

import logger from '@/lib/server/log';

import { queueEmail } from '@/features/emails/utils/queueEmail';

let errorLog: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  delete process.env.REDIS_URL;
  delete process.env.APP_ENV;
  send.mockReset();
  findUnique.mockReset();
  findUnique.mockResolvedValue({ email: 'person@example.com' });
  send.mockResolvedValue({ outcome: 'sent', id: 'message-1' });
  errorLog = vi
    .spyOn(logger, 'error')
    .mockImplementation(() => undefined as never);
  vi.spyOn(logger, 'info').mockImplementation(() => undefined as never);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('queued email delivery', () => {
  it('delivery reaches sendEmail when the queued job has a userId', async () => {
    await queueEmail({
      type: 'nonSTWinners',
      id: 'listing-1',
      userId: 'winner-a',
      triggeredBy: 'sponsor-user',
    });

    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        template: 'nonSTWinners',
        to: 'person@example.com',
        subject: 'nonSTWinners listing-1',
      }),
    );
    expect(findUnique).toHaveBeenCalledWith({
      where: { id: 'winner-a' },
      select: { email: true },
    });
  });

  it('does not call sendEmail when the queued job has no userId', async () => {
    await queueEmail({
      type: 'announceWinners',
      id: 'listing-1',
      triggeredBy: 'sponsor-user',
    });

    expect(send).not.toHaveBeenCalled();
    expect(findUnique).not.toHaveBeenCalled();
    const logged = errorLog.mock.calls
      .map((call: readonly unknown[]) => String(call[0]))
      .join('\n');
    expect(logged).toContain(
      'Inline email skipped: type=announceWinners, userId=undefined, id=listing-1',
    );
  });
});
