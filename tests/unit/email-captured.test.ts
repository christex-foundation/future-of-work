// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { NextApiHandler, NextApiRequest, NextApiResponse } from 'next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'staging';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
  process.env.AGENT_EMAIL_DOMAIN = 'agents.example.invalid';
  delete process.env.MAIL_CAPTURE;
  delete process.env.MAIL_CAPTURE_SECRET;
});

const listCapturedMailByTo = vi.hoisted(() => vi.fn());

vi.mock('@/lib/server/data/captured-mail', () => ({
  listCapturedMailByTo,
  insertCapturedMail: vi.fn(),
}));

import { MAIL_CAPTURE_HEADER } from '@/lib/mail-capture';
import { isPublicRoute } from '@/lib/server/public-routes';
import handler from '@/pages/api/email/captured';

const ADDRESS = 'ada@example.com';
const SECRET = 'unit-test-secret';
const INVITE = 'https://example.invalid/earn/signup?invite=token-1';

type Result = {
  statusCode: number;
  payload: unknown;
  headers: Record<string, string>;
};

async function invoke(
  route: NextApiHandler,
  req: {
    readonly method?: string;
    readonly query?: Record<string, string>;
    readonly headers?: Record<string, string>;
  },
): Promise<Result> {
  const result: Result = { statusCode: 0, payload: undefined, headers: {} };
  const res = {
    status(code: number) {
      result.statusCode = code;
      return this;
    },
    json(body: unknown) {
      result.payload = body;
      return this;
    },
    setHeader(name: string, value: string | readonly string[]) {
      result.headers[name.toLowerCase()] =
        typeof value === 'string' ? value : [...value].join(',');
      return this;
    },
  };
  await route(
    {
      method: req.method ?? 'GET',
      query: req.query ?? {},
      headers: req.headers ?? {},
    } as unknown as NextApiRequest,
    res as unknown as NextApiResponse,
  );
  return result;
}

describe('GET /api/email/captured', () => {
  beforeEach(() => {
    listCapturedMailByTo.mockReset();
    delete process.env.MAIL_CAPTURE;
    delete process.env.MAIL_CAPTURE_SECRET;
    process.env.APP_ENV = 'staging';
  });

  afterEach(() => {
    delete process.env.MAIL_CAPTURE;
    delete process.env.MAIL_CAPTURE_SECRET;
  });

  it('is on the public-route list', () => {
    expect(isPublicRoute('/api/email/captured')).toBe(true);
  });

  it('returns 404 when capture is off', async () => {
    const result = await invoke(handler, {
      query: { to: ADDRESS },
      headers: { [MAIL_CAPTURE_HEADER]: SECRET },
    });
    expect(result.statusCode).toBe(404);
    expect(listCapturedMailByTo).not.toHaveBeenCalled();
  });

  it('returns 404 when the secret does not match', async () => {
    process.env.MAIL_CAPTURE = 'true';
    process.env.MAIL_CAPTURE_SECRET = SECRET;
    const result = await invoke(handler, {
      query: { to: ADDRESS },
      headers: { [MAIL_CAPTURE_HEADER]: 'wrong-secret' },
    });
    expect(result.statusCode).toBe(404);
    expect(listCapturedMailByTo).not.toHaveBeenCalled();
  });

  it('returns 404 in production even with the flag and secret', async () => {
    process.env.APP_ENV = 'production';
    process.env.MAIL_CAPTURE = 'true';
    process.env.MAIL_CAPTURE_SECRET = SECRET;
    const result = await invoke(handler, {
      query: { to: ADDRESS },
      headers: { [MAIL_CAPTURE_HEADER]: SECRET },
    });
    expect(result.statusCode).toBe(404);
    expect(listCapturedMailByTo).not.toHaveBeenCalled();
  });

  it('returns 400 when authorized and to is missing', async () => {
    process.env.MAIL_CAPTURE = 'true';
    process.env.MAIL_CAPTURE_SECRET = SECRET;
    const result = await invoke(handler, {
      headers: { [MAIL_CAPTURE_HEADER]: SECRET },
    });
    expect(result.statusCode).toBe(400);
    expect(listCapturedMailByTo).not.toHaveBeenCalled();
  });

  it('returns the captured message and links when authorized', async () => {
    process.env.MAIL_CAPTURE = 'true';
    process.env.MAIL_CAPTURE_SECRET = SECRET;
    const createdAt = new Date('2026-12-08T10:00:00.000Z');
    listCapturedMailByTo.mockResolvedValue([
      {
        id: 'row-1',
        email: ADDRESS,
        subject: 'Join Acme',
        body: `<a href="${INVITE}">Click here</a>`,
        template: 'team-invite',
        createdAt,
      },
    ]);
    const result = await invoke(handler, {
      query: { to: ADDRESS },
      headers: { [MAIL_CAPTURE_HEADER]: SECRET },
    });
    expect(result.statusCode).toBe(200);
    expect(result.headers['cache-control']).toBe('private, no-store');
    expect(result.payload).toEqual({
      messages: [
        {
          id: 'row-1',
          to: ADDRESS,
          subject: 'Join Acme',
          body: `<a href="${INVITE}">Click here</a>`,
          template: 'team-invite',
          links: [INVITE],
          createdAt: createdAt.toISOString(),
        },
      ],
    });
    expect(listCapturedMailByTo).toHaveBeenCalledWith(ADDRESS);
  });
});
