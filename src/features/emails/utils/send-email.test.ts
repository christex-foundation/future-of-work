// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type {
  SendEmailInput,
  SendEmailResult,
} from '@/features/emails/utils/resend';

const send = vi.hoisted(() => vi.fn());
const insertCapturedMail = vi.hoisted(() => vi.fn());

vi.mock('@/lib/server/data/captured-mail', () => ({
  insertCapturedMail,
  listCapturedMailByTo: vi.fn(),
}));

vi.mock('resend', () => {
  class Resend {
    readonly emails = { send };
    constructor(key?: string) {
      if (key === undefined || key.length === 0) {
        throw new Error(
          'Missing API key. Pass it to the constructor `new Resend("re_123")`',
        );
      }
    }
  }
  return { Resend };
});

const ADDRESS = 'person@example.com';
const BODY = 'secret body that must not be logged';
const ENV_KEYS = [
  'APP_ENV',
  'RESEND_API_KEY',
  'MAIL_CAPTURE',
  'MAIL_CAPTURE_SECRET',
] as const;

const original: Record<(typeof ENV_KEYS)[number], string | undefined> = {
  APP_ENV: process.env.APP_ENV,
  RESEND_API_KEY: process.env.RESEND_API_KEY,
  MAIL_CAPTURE: process.env.MAIL_CAPTURE,
  MAIL_CAPTURE_SECRET: process.env.MAIL_CAPTURE_SECRET,
};

function restoreEnv(): void {
  for (const key of ENV_KEYS) {
    const value = original[key];
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
}

type LoggerSpies = {
  readonly infoLog: ReturnType<typeof vi.spyOn>;
  readonly errorLog: ReturnType<typeof vi.spyOn>;
  readonly sendEmail: (input: SendEmailInput) => Promise<SendEmailResult>;
};

async function loadSeam(): Promise<LoggerSpies> {
  const logger = (await import('@/lib/server/log')).default;
  const infoLog = vi
    .spyOn(logger, 'info')
    .mockImplementation(() => undefined as never);
  const errorLog = vi
    .spyOn(logger, 'error')
    .mockImplementation(() => undefined as never);
  const { sendEmail } = await import('@/features/emails/utils/resend');
  return { infoLog, errorLog, sendEmail };
}

function joinedLogs(spies: LoggerSpies): string {
  return [...spies.infoLog.mock.calls, ...spies.errorLog.mock.calls]
    .map((call) => String(call[0]))
    .join('\n');
}

beforeEach(() => {
  vi.resetModules();
  delete process.env.APP_ENV;
  delete process.env.RESEND_API_KEY;
  delete process.env.MAIL_CAPTURE;
  delete process.env.MAIL_CAPTURE_SECRET;
  send.mockReset();
  insertCapturedMail.mockReset();
  insertCapturedMail.mockResolvedValue(undefined);
  send.mockResolvedValue({ data: { id: 'message-1' }, error: null });
});

afterEach(() => {
  restoreEnv();
  vi.restoreAllMocks();
});

describe('sendEmail', () => {
  it('sends through the provider in production', async () => {
    process.env.APP_ENV = 'production';
    process.env.RESEND_API_KEY = 'test-key';
    const seam = await loadSeam();

    const result = await seam.sendEmail({
      template: 'application',
      from: 'Earn <notifications@example.invalid>',
      to: ADDRESS,
      subject: 'application record-1',
      text: BODY,
    });

    expect(result).toEqual({ outcome: 'sent', id: 'message-1' });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        to: ADDRESS,
        subject: 'application record-1',
        text: BODY,
      }),
    );
    expect(send.mock.calls[0]?.[0]).not.toHaveProperty('template');
  });

  it.each(['staging', 'preview', 'development'] as const)(
    '[AC:I255-4] does not call the provider in %s even when the key is set',
    async (appEnv) => {
      process.env.APP_ENV = appEnv;
      process.env.RESEND_API_KEY = 'test-key';
      const seam = await loadSeam();

      const result = await seam.sendEmail({
        template: 'application',
        from: 'Earn <notifications@example.invalid>',
        to: ADDRESS,
        subject: 'application record-1',
        text: BODY,
      });

      expect(result).toEqual({ outcome: 'captured' });
      expect(send).not.toHaveBeenCalled();
      expect(joinedLogs(seam)).toContain(
        'Email captured: template=application',
      );
      expect(joinedLogs(seam)).not.toContain('domain=');
      expect(joinedLogs(seam)).not.toContain('example.com');
      expect(joinedLogs(seam)).not.toContain(ADDRESS);
      expect(joinedLogs(seam)).not.toContain(BODY);
      expect(joinedLogs(seam)).not.toContain('person');
      expect(insertCapturedMail).not.toHaveBeenCalled();
    },
  );

  it('persists invite markup so the invite href is in the body', async () => {
    process.env.APP_ENV = 'staging';
    process.env.MAIL_CAPTURE = 'true';
    process.env.MAIL_CAPTURE_SECRET = 'unit-test-secret';
    const { InviteMemberTemplate } = await import(
      '@/features/emails/components/inviteMemberTemplate'
    );
    const seam = await loadSeam();
    const invite = 'https://example.invalid/earn/signup?invite=token-1';

    const result = await seam.sendEmail({
      template: 'team-invite',
      from: 'Earn <notifications@example.invalid>',
      to: ADDRESS,
      subject: 'Join Acme',
      react: InviteMemberTemplate({
        senderName: 'Pat Lee',
        sponsorName: 'Acme',
        link: invite,
      }),
    });

    expect(result).toEqual({ outcome: 'captured' });
    expect(send).not.toHaveBeenCalled();
    expect(insertCapturedMail).toHaveBeenCalledTimes(1);
    const persisted = insertCapturedMail.mock.calls[0]?.[0] as {
      readonly body: string;
    };
    expect(persisted.body).toContain(invite);
  });

  it('persists the rendered body when MAIL_CAPTURE is true', async () => {
    process.env.APP_ENV = 'staging';
    process.env.MAIL_CAPTURE = 'true';
    process.env.MAIL_CAPTURE_SECRET = 'unit-test-secret';
    process.env.RESEND_API_KEY = 'test-key';
    const seam = await loadSeam();

    const result = await seam.sendEmail({
      template: 'application',
      from: 'Earn <notifications@example.invalid>',
      to: ADDRESS,
      subject: 'application record-1',
      text: BODY,
    });

    expect(result).toEqual({ outcome: 'captured' });
    expect(send).not.toHaveBeenCalled();
    expect(insertCapturedMail).toHaveBeenCalledTimes(1);
    expect(insertCapturedMail).toHaveBeenCalledWith({
      to: ADDRESS,
      subject: 'application record-1',
      body: BODY,
      template: 'application',
    });
  });

  it('does not persist in production even when MAIL_CAPTURE is true', async () => {
    process.env.APP_ENV = 'production';
    process.env.MAIL_CAPTURE = 'true';
    process.env.MAIL_CAPTURE_SECRET = 'unit-test-secret';
    process.env.RESEND_API_KEY = 'test-key';
    const seam = await loadSeam();

    const result = await seam.sendEmail({
      template: 'application',
      from: 'Earn <notifications@example.invalid>',
      to: ADDRESS,
      subject: 'application record-1',
      text: BODY,
    });

    expect(result).toEqual({ outcome: 'sent', id: 'message-1' });
    expect(send).toHaveBeenCalledTimes(1);
    expect(insertCapturedMail).not.toHaveBeenCalled();
  });

  it('[AC:I255-4] does not call the provider when APP_ENV is Production', async () => {
    process.env.APP_ENV = 'Production';
    process.env.RESEND_API_KEY = 'test-key';
    const seam = await loadSeam();

    const result = await seam.sendEmail({
      template: 'application',
      from: 'Earn <notifications@example.invalid>',
      to: ADDRESS,
      subject: 'application record-1',
      text: BODY,
    });

    expect(result).toEqual({ outcome: 'captured' });
    expect(send).not.toHaveBeenCalled();
  });

  it('[AC:I255-4] does not call the provider when APP_ENV is unset', async () => {
    process.env.RESEND_API_KEY = 'test-key';
    const seam = await loadSeam();

    const result = await seam.sendEmail({
      template: 'application',
      from: 'Earn <notifications@example.invalid>',
      to: ADDRESS,
      subject: 'application record-1',
      text: BODY,
    });

    expect(result).toEqual({ outcome: 'captured' });
    expect(send).not.toHaveBeenCalled();
    expect(joinedLogs(seam)).toContain('Email captured: template=application');
    expect(joinedLogs(seam)).not.toContain('domain=');
    expect(joinedLogs(seam)).not.toContain('example.com');
    expect(joinedLogs(seam)).not.toContain(ADDRESS);
    expect(joinedLogs(seam)).not.toContain(BODY);
  });

  it('skips in production when the key is unset', async () => {
    process.env.APP_ENV = 'production';
    const seam = await loadSeam();

    const result = await seam.sendEmail({
      template: 'application',
      from: 'Earn <notifications@example.invalid>',
      to: ADDRESS,
      subject: 'application record-1',
      text: BODY,
    });

    expect(result).toEqual({ outcome: 'skipped' });
    expect(send).not.toHaveBeenCalled();
    expect(joinedLogs(seam)).toContain('Email skipped: template=application');
    expect(joinedLogs(seam)).not.toContain(ADDRESS);
  });
});
