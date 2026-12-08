import type { NextApiRequest, NextApiResponse } from 'next';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
});

import logger from '@/lib/server/log';
import handler from '@/pages/api/email/manual/support';

const ADDRESS = 'person@superteam.fun';

vi.mock('resend', () => ({
  Resend: class {
    readonly emails = {
      send: vi.fn().mockResolvedValue({ data: { id: 'msg_1' }, error: null }),
    };
  },
}));

describe('support email log', () => {
  afterEach(() => {
    delete process.env.RESEND_API_KEY;
    vi.restoreAllMocks();
  });

  it('does not write the email address', async () => {
    process.env.RESEND_API_KEY = 'test-key';
    const calls: string[] = [];
    const record = (...args: readonly unknown[]): undefined => {
      calls.push(args.map((arg) => String(arg)).join(' '));
      return undefined;
    };
    vi.spyOn(logger, 'debug').mockImplementation(record as never);
    vi.spyOn(logger, 'info').mockImplementation(record as never);
    vi.spyOn(logger, 'warn').mockImplementation(record as never);
    vi.spyOn(logger, 'error').mockImplementation(record as never);

    const req = {
      method: 'POST',
      body: {
        email: ADDRESS,
        subject: 'QA synthetic',
        description: 'Synthetic QA message only.',
      },
      headers: {},
      socket: { remoteAddress: '127.0.0.1' },
    };
    const res = {
      statusCode: 0,
      payload: undefined as unknown,
      status(code: number) {
        this.statusCode = code;
        return this;
      },
      json(body: unknown) {
        this.payload = body;
        return this;
      },
      setHeader() {
        return this;
      },
    };

    await handler(
      req as unknown as NextApiRequest,
      res as unknown as NextApiResponse,
    );

    const logged = calls.join('\n');
    expect(logged).toContain('email');
    expect(logged).not.toContain(ADDRESS);
    expect(logged).not.toContain('127.0.0.1');
    expect(res.statusCode).toBe(200);
  });
});
