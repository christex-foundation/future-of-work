// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { NextApiHandler, NextApiRequest, NextApiResponse } from 'next';
import { Webhook } from 'svix';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const SECRET = vi.hoisted(() => 'whsec_dGVzdC13ZWJob29rLXNlY3JldC1ieXRlcw==');

const COMPLAINED = {
  type: 'email.complained',
  created_at: '2026-01-01T00:00:00.000Z',
  data: {
    created_at: '2026-01-01T00:00:00.000Z',
    email_id: 'qa-unit-unprocessed',
    from: 'qa@example.com',
    subject: 'qa-unit-unprocessed-webhook',
    to: ['qa-talent-1@example.com'],
  },
} as const;

const payloadStore = vi.hoisted(() => ({ body: '' }));

const prisma = vi.hoisted(() => ({
  user: { findMany: vi.fn() },
  emailSettings: { deleteMany: vi.fn() },
  blockedEmail: { create: vi.fn() },
  resendLogs: { create: vi.fn(), findMany: vi.fn() },
  resendWebhookDelivery: { create: vi.fn(), deleteMany: vi.fn() },
  $transaction: vi.fn(),
}));

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
  process.env.WEBHOOK_SECRET = SECRET;
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.VERCEL;
});

vi.mock('micro', () => ({
  buffer: async () => payloadStore.body,
}));

vi.mock('@/prisma', () => ({ prisma }));

import webhookHandler from '@/pages/api/email/webhook/index';
import { PrismaClientKnownRequestError } from '@/prisma/internal/prismaNamespace';

function pagesResponse(): NextApiResponse & {
  statusCode: number;
  payload: unknown;
} {
  const response = {
    statusCode: 200,
    payload: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: unknown) {
      this.payload = body;
      return this;
    },
    send(body: unknown) {
      this.payload = body;
      return this;
    },
    end() {
      return this;
    },
    setHeader() {
      return this;
    },
  };
  return response as unknown as NextApiResponse & {
    statusCode: number;
    payload: unknown;
  };
}

async function post(
  headers: Record<string, string>,
): Promise<{ statusCode: number; payload: unknown }> {
  const res = pagesResponse();
  await (webhookHandler as NextApiHandler)(
    {
      method: 'POST',
      headers,
    } as NextApiRequest,
    res,
  );
  return { statusCode: res.statusCode, payload: res.payload };
}

function signedHeaders(): Record<string, string> {
  const timestamp = new Date();
  const id = 'msg_unit_delivery_webhook';
  const signature = new Webhook(SECRET).sign(id, timestamp, payloadStore.body);
  return {
    'svix-id': id,
    'svix-timestamp': String(Math.floor(timestamp.getTime() / 1000)),
    'svix-signature': signature,
  };
}

function listenLogs(): string[] {
  const lines: string[] = [];
  const push = (chunk: string | Uint8Array): boolean => {
    lines.push(String(chunk));
    return true;
  };
  vi.spyOn(process.stdout, 'write').mockImplementation(push);
  vi.spyOn(process.stderr, 'write').mockImplementation(push);
  return lines;
}

function assertRejected(result: {
  statusCode: number;
  payload: unknown;
}): void {
  expect(result.statusCode).toBe(401);
  expect(result.statusCode).toBeLessThan(500);
  const body = JSON.stringify(result.payload);
  expect(body).not.toContain('WEBHOOK_SECRET');
  expect(body).not.toContain('secret_unconfigured');
  expect(body).not.toContain("Secret can't be empty");
  expect(body).not.toContain(SECRET);
  expect(prisma.user.findMany).not.toHaveBeenCalled();
  expect(prisma.emailSettings.deleteMany).not.toHaveBeenCalled();
  expect(prisma.blockedEmail.create).not.toHaveBeenCalled();
  expect(prisma.resendLogs.create).not.toHaveBeenCalled();
  expect(prisma.resendLogs.findMany).not.toHaveBeenCalled();
  expect(prisma.resendWebhookDelivery.create).not.toHaveBeenCalled();
  expect(prisma.resendWebhookDelivery.deleteMany).not.toHaveBeenCalled();
  expect(prisma.$transaction).not.toHaveBeenCalled();
}

function uniqueConstraintError(): PrismaClientKnownRequestError {
  return new PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: '0',
    meta: { modelName: 'ResendWebhookDelivery', target: ['event_id'] },
  });
}

describe('POST /api/email/webhook signature', () => {
  beforeEach(() => {
    payloadStore.body = JSON.stringify(COMPLAINED);
    vi.stubEnv('WEBHOOK_SECRET', SECRET);
    prisma.user.findMany.mockReset();
    prisma.emailSettings.deleteMany.mockReset();
    prisma.blockedEmail.create.mockReset();
    prisma.resendLogs.create.mockReset();
    prisma.resendLogs.findMany.mockReset();
    prisma.resendWebhookDelivery.create.mockReset();
    prisma.resendWebhookDelivery.deleteMany.mockReset();
    prisma.$transaction.mockReset();
    prisma.resendWebhookDelivery.create.mockResolvedValue({
      eventId: 'msg_unit_delivery_webhook',
    });
    prisma.resendWebhookDelivery.deleteMany.mockResolvedValue({ count: 0 });
    prisma.$transaction.mockImplementation(
      async (run: (tx: typeof prisma) => Promise<unknown>) => run(prisma),
    );
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  const unsignedDeliveryRejected = async (): Promise<void> => {
    const result = await post({});
    assertRejected(result);
  };

  it(
    '[AC:I242-17] an unsigned delivery webhook is rejected with 401',
    unsignedDeliveryRejected,
  );
  it(
    '[AC:I242-19] an unsigned delivery webhook is rejected with 401',
    unsignedDeliveryRejected,
  );

  const badSignatureDeliveryRejected = async (): Promise<void> => {
    const result = await post({
      'svix-id': 'msg_unit_bad_sig',
      'svix-timestamp': String(Math.floor(Date.now() / 1000)),
      'svix-signature': 'v1,deadbeefdeadbeefdeadbeefdeadbeef',
    });
    assertRejected(result);
  };

  it(
    '[AC:I242-17] a bad-signature delivery webhook is rejected with 401',
    badSignatureDeliveryRejected,
  );
  it(
    '[AC:I242-19] a bad-signature delivery webhook is rejected with 401',
    badSignatureDeliveryRejected,
  );

  const missingWebhookSecretFailsClosed = async (): Promise<void> => {
    const lines = listenLogs();
    delete process.env.WEBHOOK_SECRET;
    const result = await post(signedHeaders());
    assertRejected(result);
    const logged = lines.join('');
    expect(logged).toContain('webhook.secret_unconfigured');
    expect(logged).not.toContain(SECRET);
  };

  it(
    '[AC:I242-17] a missing WEBHOOK_SECRET fails closed with 401',
    missingWebhookSecretFailsClosed,
  );
  it(
    '[AC:I242-19] a missing WEBHOOK_SECRET fails closed with 401',
    missingWebhookSecretFailsClosed,
  );

  it('processes a delivery event when the provider signature matches', async () => {
    prisma.user.findMany.mockResolvedValue([]);
    prisma.resendLogs.create.mockResolvedValue({ id: '1' });
    const before = Date.now();
    const result = await post(signedHeaders());
    expect(result.statusCode).toBe(200);
    expect(prisma.resendWebhookDelivery.create).toHaveBeenCalledOnce();
    expect(prisma.resendLogs.create).toHaveBeenCalledOnce();
    expect(prisma.resendWebhookDelivery.deleteMany).toHaveBeenCalledOnce();
    const cutoff = prisma.resendWebhookDelivery.deleteMany.mock.calls[0]?.[0]
      ?.where?.createdAt?.lt as Date;
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    expect(cutoff).toBeInstanceOf(Date);
    expect(before - cutoff.getTime()).toBeGreaterThan(sevenDaysMs - 1000);
    expect(before - cutoff.getTime()).toBeLessThan(sevenDaysMs + 1000);
  });

  it('replays a signed payload inside 300s with no second side effect and 200', async () => {
    prisma.user.findMany.mockResolvedValue([{ id: 'user-1' }]);
    prisma.emailSettings.deleteMany.mockResolvedValue({ count: 1 });
    prisma.resendLogs.create.mockResolvedValue({ id: '1' });
    const headers = signedHeaders();

    const first = await post(headers);
    expect(first.statusCode).toBe(200);
    expect(prisma.emailSettings.deleteMany).toHaveBeenCalledOnce();
    expect(prisma.resendLogs.create).toHaveBeenCalledOnce();
    expect(prisma.resendWebhookDelivery.create).toHaveBeenCalledOnce();

    prisma.resendWebhookDelivery.create.mockRejectedValueOnce(
      uniqueConstraintError(),
    );

    const replay = await post(headers);
    expect(replay.statusCode).toBe(200);
    expect(prisma.emailSettings.deleteMany).toHaveBeenCalledOnce();
    expect(prisma.resendLogs.create).toHaveBeenCalledOnce();
    expect(prisma.resendLogs.findMany).not.toHaveBeenCalled();
    expect(prisma.blockedEmail.create).not.toHaveBeenCalled();
    expect(prisma.resendWebhookDelivery.create).toHaveBeenCalledTimes(2);
  });

  it('lets a retry process after a failed first delivery', async () => {
    prisma.user.findMany.mockResolvedValue([{ id: 'user-1' }]);
    prisma.emailSettings.deleteMany.mockResolvedValue({ count: 1 });
    prisma.resendLogs.create
      .mockRejectedValueOnce(new Error('resend_logs write failed'))
      .mockResolvedValue({ id: '1' });

    let stored = false;
    prisma.resendWebhookDelivery.create.mockImplementation(async () => {
      if (stored) {
        throw uniqueConstraintError();
      }
      stored = true;
      return { eventId: 'msg_unit_delivery_webhook' };
    });
    prisma.$transaction.mockImplementation(
      async (run: (tx: typeof prisma) => Promise<unknown>) => {
        const snapshot = stored;
        try {
          return await run(prisma);
        } catch (error) {
          stored = snapshot;
          throw error;
        }
      },
    );

    const headers = signedHeaders();
    const first = await post(headers);
    expect(first.statusCode).toBe(500);
    expect(prisma.emailSettings.deleteMany).toHaveBeenCalledOnce();
    expect(prisma.resendLogs.create).toHaveBeenCalledOnce();

    const retry = await post(headers);
    expect(retry.statusCode).toBe(200);
    expect(prisma.emailSettings.deleteMany).toHaveBeenCalledTimes(2);
    expect(prisma.resendLogs.create).toHaveBeenCalledTimes(2);
  });

  it('handles a concurrent duplicate as a unique-constraint 200', async () => {
    prisma.user.findMany.mockResolvedValue([{ id: 'user-1' }]);
    prisma.emailSettings.deleteMany.mockResolvedValue({ count: 1 });
    prisma.resendLogs.create.mockResolvedValue({ id: '1' });

    let inflight = false;
    let stored = false;
    prisma.resendWebhookDelivery.create.mockImplementation(async () => {
      if (stored || inflight) {
        throw uniqueConstraintError();
      }
      inflight = true;
      await Promise.resolve();
      stored = true;
      inflight = false;
      return { eventId: 'msg_unit_delivery_webhook' };
    });

    const headers = signedHeaders();
    const [first, second] = await Promise.all([post(headers), post(headers)]);
    const statuses = [first.statusCode, second.statusCode].sort(
      (a, b) => a - b,
    );
    expect(statuses).toEqual([200, 200]);
    expect(prisma.emailSettings.deleteMany).toHaveBeenCalledOnce();
    expect(prisma.resendLogs.create).toHaveBeenCalledOnce();
    expect(prisma.resendWebhookDelivery.create).toHaveBeenCalledTimes(2);
  });
});
