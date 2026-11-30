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

vi.mock('./resend', () => ({
  resend: {
    emails: {
      send,
    },
  },
}));

import logger from '@/lib/logger';

import { queueEmail } from './queueEmail';

let errorLog: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  delete process.env.REDIS_URL;
  send.mockReset();
  findUnique.mockReset();
  findUnique.mockResolvedValue({ email: 'person@example.com' });
  send.mockResolvedValue({ data: { id: 'message-1' }, error: null });
  errorLog = vi
    .spyOn(logger, 'error')
    .mockImplementation(() => undefined as never);
  vi.spyOn(logger, 'info').mockImplementation(() => undefined as never);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('queueEmail without REDIS_URL', () => {
  it('sends through Resend', async () => {
    await queueEmail({
      type: 'application',
      id: 'record-1',
      userId: 'user-1',
      triggeredBy: 'user-9',
    });

    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'person@example.com',
        subject: 'application record-1',
      }),
    );
  });

  it('logs a send failure and does not throw', async () => {
    send.mockRejectedValue(new Error('resend down'));

    await expect(
      queueEmail({
        type: 'application',
        id: 'record-1',
        userId: 'user-1',
        triggeredBy: 'user-9',
      }),
    ).resolves.toBeUndefined();

    const logged = errorLog.mock.calls
      .map((call: readonly unknown[]) => String(call[0]))
      .join('\n');
    expect(logged).toContain('type=application');
    expect(logged).toContain('userId=user-1');
    expect(logged).not.toContain('person@example.com');
  });

  it('logs a timeout and does not throw', async () => {
    send.mockImplementation(() => new Promise(() => undefined));
    vi.useFakeTimers();

    const pending = queueEmail({
      type: 'application',
      id: 'record-1',
      userId: 'user-1',
      triggeredBy: 'user-9',
    });
    await vi.advanceTimersByTimeAsync(5_000);

    await expect(pending).resolves.toBeUndefined();
    const logged = errorLog.mock.calls
      .map((call: readonly unknown[]) => String(call[0]))
      .join('\n');
    expect(logged).toContain('reason=timeout');
    expect(logged).toContain('userId=user-1');
    expect(logged).not.toContain('person@example.com');
  });
});
