import type { NextApiRequest, NextApiResponse } from 'next';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

const send = vi.hoisted(() => vi.fn());
const findUnique = vi.hoisted(() => vi.fn());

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

vi.mock('@/prisma', () => ({
  prisma: {
    user: {
      findUnique,
    },
    userSponsors: {
      findUnique: async ({
        where,
      }: {
        where: { userId_sponsorId: { userId: string; sponsorId: string } };
      }) =>
        where.userId_sponsorId.userId === 'user-1' &&
        where.userId_sponsorId.sponsorId === 'sponsor-1'
          ? { sponsorId: 'sponsor-1' }
          : null,
      findFirst: async ({ where }: { where: { userId: string } }) =>
        where.userId === 'user-1' ? { sponsorId: 'sponsor-1' } : null,
    },
    blockedEmail: {
      findUnique: async () => null,
    },
    userInvites: {
      create: async () => ({ id: 'invite-1' }),
    },
  },
}));

vi.mock('@/lib/privy', () => ({
  privy: {},
}));

vi.mock('@/features/auth/utils/getPrivyToken', () => ({
  getPrivyToken: async () => 'did:privy:user-1',
}));

import logger from '@/lib/server/log';

const ADDRESS = 'person@example.com';
const CAPTURED = 'Email captured: template=application';

const emailModules = [
  '@/features/emails/utils/resend',
  '@/features/emails/utils/deliver-queued-email',
  '@/features/emails/utils/queueEmail',
  '@/pages/api/email/manual/support',
  '@/pages/api/email/manual/welcome-sponsor',
  '@/pages/api/email/manual/welcome-talent',
  '@/pages/api/sponsor-dashboard/members/invite',
] as const;

function joinedLogs(
  spies: readonly { mock: { calls: readonly (readonly unknown[])[] } }[],
): string {
  return spies
    .flatMap((spy) => spy.mock.calls.map((call) => String(call[0])))
    .join('\n');
}

let errorLog: ReturnType<typeof vi.spyOn>;
let infoLog: ReturnType<typeof vi.spyOn>;

beforeAll(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
});

beforeEach(() => {
  delete process.env.REDIS_URL;
  delete process.env.RESEND_API_KEY;
  send.mockReset();
  send.mockResolvedValue({ data: { id: 'message-1' }, error: null });
  findUnique.mockReset();
  findUnique.mockResolvedValue({ id: 'user-1', email: ADDRESS });
  errorLog = vi
    .spyOn(logger, 'error')
    .mockImplementation(() => undefined as never);
  infoLog = vi
    .spyOn(logger, 'info')
    .mockImplementation(() => undefined as never);
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function queueApplication(): Promise<void> {
  const { queueEmail } = await import('./queueEmail');
  await queueEmail({
    type: 'application',
    id: 'record-1',
    userId: 'user-1',
    triggeredBy: 'user-9',
  });
}

describe('resend client', () => {
  it('imports the email modules when RESEND_API_KEY is unset', async () => {
    for (const path of emailModules) {
      await expect(import(path)).resolves.toBeDefined();
    }
    expect(send).not.toHaveBeenCalled();
  });

  it('resolves inline queueEmail and sends nothing when the key is unset', async () => {
    await expect(queueApplication()).resolves.toBeUndefined();

    expect(send).not.toHaveBeenCalled();
    expect(infoLog).toHaveBeenCalledWith(CAPTURED);
    expect(joinedLogs([errorLog, infoLog])).not.toContain('domain=');
    expect(joinedLogs([errorLog, infoLog])).not.toContain(ADDRESS);
  });

  it('resolves inline queueEmail and sends nothing when the key is empty', async () => {
    process.env.RESEND_API_KEY = '';

    await expect(queueApplication()).resolves.toBeUndefined();

    expect(send).not.toHaveBeenCalled();
    expect(infoLog).toHaveBeenCalledWith(CAPTURED);
    expect(joinedLogs([errorLog, infoLog])).not.toContain('domain=');
    expect(joinedLogs([errorLog, infoLog])).not.toContain(ADDRESS);
  });

  it('captures instead of sending when the key is set outside production', async () => {
    process.env.RESEND_API_KEY = 'test-key';

    await expect(queueApplication()).resolves.toBeUndefined();

    expect(send).not.toHaveBeenCalled();
    expect(infoLog).toHaveBeenCalledWith(CAPTURED);
    expect(joinedLogs([errorLog, infoLog])).not.toContain('domain=');
    expect(joinedLogs([errorLog, infoLog])).not.toContain(ADDRESS);
  });

  it('returns the support send-error response when the key is unset', async () => {
    const supportAddress = 'person@superteam.fun';
    const { default: handler } = await import(
      '@/pages/api/email/manual/support'
    );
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
      {
        method: 'POST',
        body: {
          email: supportAddress,
          subject: 'QA synthetic',
          description: 'Synthetic QA message only.',
        },
        headers: {},
        socket: { remoteAddress: '127.0.0.1' },
      } as unknown as NextApiRequest,
      res as unknown as NextApiResponse,
    );

    expect(res.statusCode).toBe(200);
    expect(res.payload).toEqual({ success: true });
    expect(send).not.toHaveBeenCalled();
    expect(infoLog).toHaveBeenCalledWith('Email captured: template=support');
    expect(joinedLogs([errorLog, infoLog])).not.toContain('domain=');
    expect(joinedLogs([errorLog, infoLog])).not.toContain(supportAddress);
  });

  it('returns the welcome sponsor response when the key is unset', async () => {
    const { default: handler } = await import(
      '@/pages/api/email/manual/welcome-sponsor'
    );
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
      { headers: {}, cookies: {} } as unknown as NextApiRequest,
      res as unknown as NextApiResponse,
    );

    expect(res.statusCode).toBe(200);
    expect(res.payload).toEqual({ message: 'Ok' });
    expect(send).not.toHaveBeenCalled();
    expect(infoLog).toHaveBeenCalledWith(
      'Email captured: template=welcome-sponsor',
    );
    expect(joinedLogs([errorLog, infoLog])).not.toContain('domain=');
    expect(joinedLogs([errorLog, infoLog])).not.toContain(ADDRESS);
  });

  it('returns the member invite response when the key is unset', async () => {
    findUnique.mockImplementation(
      async (args: { readonly select?: Readonly<Record<string, boolean>> }) => {
        const select = args.select ?? {};
        if ('currentSponsor' in select) {
          return {
            id: 'user-1',
            email: ADDRESS,
            firstName: 'Pat',
            lastName: 'Lee',
            role: 'ADMIN',
            currentSponsor: { id: 'sponsor-1', name: 'Acme' },
            UserSponsors: [{ sponsorId: 'sponsor-1', role: 'ADMIN' }],
          };
        }
        return {
          id: 'user-1',
          email: ADDRESS,
          currentSponsorId: 'sponsor-1',
          role: 'ADMIN',
          isBlocked: false,
        };
      },
    );
    const { default: handler } = await import(
      '@/pages/api/sponsor-dashboard/members/invite'
    );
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
      {
        body: { email: 'person@superteam.fun', memberType: 'MEMBER' },
        headers: {},
        cookies: {},
      } as unknown as NextApiRequest,
      res as unknown as NextApiResponse,
    );

    expect(res.statusCode).toBe(200);
    expect(res.payload).toEqual({ message: 'Invite sent successfully.' });
    expect(send).not.toHaveBeenCalled();
    expect(infoLog).toHaveBeenCalledWith(
      'Email captured: template=team-invite',
    );
    expect(joinedLogs([errorLog, infoLog])).not.toContain('domain=');
    expect(joinedLogs([errorLog, infoLog])).not.toContain(
      'person@superteam.fun',
    );
  });
});
