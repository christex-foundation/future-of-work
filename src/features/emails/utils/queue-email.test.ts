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

vi.mock('./resend', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    sendEmail: send,
  };
});

import logger from '@/lib/server/log';

import { SEND_TIMEOUT_MS } from './deliver-queued-email';
import { queueEmail } from './queueEmail';

let errorLog: ReturnType<typeof vi.spyOn>;
let infoLog: ReturnType<typeof vi.spyOn>;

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
  infoLog = vi
    .spyOn(logger, 'info')
    .mockImplementation(() => undefined as never);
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
        template: 'application',
        to: 'person@example.com',
        subject: 'application record-1',
      }),
    );
    const logged = infoLog.mock.calls
      .map((call: readonly unknown[]) => String(call[0]))
      .join('\n');
    expect(logged).toContain(
      'Inline email sent: type=application, userId=user-1',
    );
    expect(logged).not.toContain('person@example.com');
  });

  it('logs a send failure and does not throw', async () => {
    send.mockResolvedValue({ outcome: 'failed', reason: 'resend down' });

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

  it('captures inline when APP_ENV is not production even if REDIS_URL is set', async () => {
    process.env.APP_ENV = 'staging';
    process.env.REDIS_URL = 'redis://127.0.0.1:6379';
    send.mockResolvedValue({ outcome: 'captured' });

    await queueEmail({
      type: 'application',
      id: 'record-1',
      userId: 'user-1',
      triggeredBy: 'user-9',
    });

    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        template: 'application',
        to: 'person@example.com',
      }),
    );
  });

  it('aborts the inline Resend send at SEND_TIMEOUT_MS and still resolves', async () => {
    send.mockImplementation(() => new Promise(() => undefined));
    vi.useFakeTimers();

    let settled = false;
    const pending = queueEmail({
      type: 'application',
      id: 'record-1',
      userId: 'user-1',
      triggeredBy: 'user-9',
    }).then((value) => {
      settled = true;
      return value;
    });
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(SEND_TIMEOUT_MS - 1);
    expect(settled).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    await expect(pending).resolves.toBeUndefined();
    const logged = errorLog.mock.calls
      .map((call: readonly unknown[]) => String(call[0]))
      .join('\n');
    expect(logged).toContain('reason=timeout');
    expect(logged).toContain('userId=user-1');
    expect(logged).not.toContain('person@example.com');
  });
});
