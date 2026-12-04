import { afterEach, describe, expect, it, vi } from 'vitest';

import { runWithRequestId } from '@/lib/request-context';
import {
  INTERNAL_ERROR_MESSAGE,
  internalErrorBody,
} from '@/lib/server/api-error';

type LogLine = {
  readonly level: string;
  readonly msg: string;
  readonly requestId: string | null;
  readonly data?: {
    readonly requestId?: string;
    readonly error?: {
      readonly name?: string;
      readonly message?: string;
      readonly code?: unknown;
    };
  };
};

function listen(): string[] {
  const lines: string[] = [];
  const push = (chunk: string | Uint8Array): boolean => {
    lines.push(String(chunk));
    return true;
  };
  vi.spyOn(process.stdout, 'write').mockImplementation(push);
  vi.spyOn(process.stderr, 'write').mockImplementation(push);
  return lines;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('internalErrorBody', () => {
  it('hides Prisma text and logs it server-side with the bound request id', () => {
    const lines = listen();
    const prismaError = Object.assign(
      new Error('Unique constraint failed on the fields: (`email`)'),
      { name: 'PrismaClientKnownRequestError', code: 'P2002' },
    );

    const body = runWithRequestId('req-test1', () =>
      internalErrorBody(prismaError),
    );

    expect(body.error).toBe(INTERNAL_ERROR_MESSAGE);
    expect(body.requestId).toBe('req-test1');
    expect(JSON.stringify(body)).not.toContain('Unique constraint');
    expect(JSON.stringify(body)).not.toContain('email');
    expect(JSON.stringify(body)).not.toContain('P2002');

    const logged = JSON.parse(lines[0] ?? '{}') as LogLine;
    expect(logged.level).toBe('error');
    expect(logged.msg).toBe('api.internal_error');
    expect(logged.requestId).toBe('req-test1');
    expect(logged.data?.error?.message).toContain('Unique constraint');
    expect(logged.data?.error?.code).toBe('P2002');
  });

  it('mints a request id when none is bound', () => {
    listen();
    const body = internalErrorBody(new Error('relation "User" does not exist'));
    expect(body.error).toBe(INTERNAL_ERROR_MESSAGE);
    expect(body.requestId.length).toBeGreaterThanOrEqual(8);
    expect(JSON.stringify(body)).not.toContain('does not exist');
  });
});
