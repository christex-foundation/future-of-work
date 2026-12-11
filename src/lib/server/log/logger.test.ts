import { afterEach, describe, expect, it, vi } from 'vitest';

import logger, { maskLogString } from '.';
import { enterRequestId, runWithRequestId } from '@/lib/request-context';

type LogLine = {
  readonly time: string;
  readonly level: string;
  readonly msg: string;
  readonly requestId: string | null;
  readonly env: string;
  readonly sha?: string;
  readonly data?: unknown;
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

function parseLine(chunk: string): LogLine {
  return JSON.parse(chunk.trim()) as LogLine;
}

describe('logger', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    delete process.env.GIT_SHA;
  });

  it('writes one JSON line with the required fields', () => {
    vi.stubEnv('APP_ENV', 'test');
    delete process.env.GIT_SHA;
    const lines = listen();

    logger.info('hello');

    expect(lines).toHaveLength(1);
    const line = parseLine(lines[0] ?? '');
    expect(line.level).toBe('info');
    expect(line.msg).toBe('hello');
    expect(line.requestId).toBeNull();
    expect(line.env).toBe('test');
    expect(line.sha).toBeUndefined();
    expect(line).not.toHaveProperty('ts');
    expect(Object.keys(line).sort()).toEqual([
      'env',
      'level',
      'msg',
      'requestId',
      'time',
    ]);
    expect(Number.isNaN(Date.parse(line.time))).toBe(false);
    expect(lines[0]?.endsWith('\n')).toBe(true);
  });

  it('adds sha only when GIT_SHA is set', () => {
    vi.stubEnv('APP_ENV', 'production');
    vi.stubEnv('GIT_SHA', 'abc123');
    const lines = listen();

    logger.error('failed');

    const line = parseLine(lines[0] ?? '');
    expect(line.level).toBe('error');
    expect(line.env).toBe('production');
    expect(line.sha).toBe('abc123');
  });

  it('uses the bound request id', () => {
    vi.stubEnv('APP_ENV', 'test');
    const lines = listen();

    runWithRequestId('req-1234', () => {
      logger.info('inside');
    });
    logger.info('outside');

    expect(parseLine(lines[0] ?? '').requestId).toBe('req-1234');
    expect(parseLine(lines[1] ?? '').requestId).toBeNull();
  });

  it('keeps a request id entered for this task', async () => {
    vi.stubEnv('APP_ENV', 'test');
    const lines = listen();

    enterRequestId('after-await');
    await Promise.resolve();
    logger.info('later');

    expect(parseLine(lines[0] ?? '').requestId).toBe('after-await');
  });

  it('[AC:S10] masks email, phone, wallet, token, and ip text', () => {
    vi.stubEnv('APP_ENV', 'test');
    const lines = listen();
    logger.info(
      'user ada@example.com +15551212 0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa 203.0.113.9 2001:db8::1 Bearer abcdefgh.ijklmnop.qrstuvwx eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N',
      { email: 'ada@example.com', note: '203.0.113.10' },
    );

    const raw = lines[0] ?? '';
    expect(raw).not.toContain('ada@example.com');
    expect(raw).not.toContain('+15551212');
    expect(raw).not.toContain('0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
    expect(raw).not.toContain('203.0.113.9');
    expect(raw).not.toContain('203.0.113.10');
    expect(raw).not.toContain('2001:db8');
    expect(raw).not.toContain('eyJhbGciOi');
    const line = parseLine(raw);
    expect(line.msg).toContain('[email]');
    expect(line.msg).toContain('[phone]');
    expect(line.msg).toContain('[wallet]');
    expect(line.msg).toContain('[ip]');
    expect(line.msg).toContain('[token]');
    expect(line.data).toEqual({ email: '[redacted]', note: '[ip]' });
  });

  it('masks Solana base58 addresses', () => {
    expect(maskLogString('payout 11111111111111111111111111111111 done')).toBe(
      'payout [wallet] done',
    );
  });

  it('masks 12-word and 24-word seed phrases', () => {
    const twelve =
      'able acid also army auto axis baby ball band bank barn bash';
    const twentyFour = `${twelve} bath bean belt best bike blue boat bomb born both bowl brim`;
    expect(maskLogString(`backup: ${twelve}`)).toBe('backup: [seed]');
    expect(maskLogString(`backup: ${twentyFour}`)).toBe('backup: [seed]');
  });

  it('does not over-mask ordinary prose', () => {
    const prose = 'Please refresh the listing page after you save the draft.';
    expect(maskLogString(prose)).toBe(prose);
  });

  it('redacts api key query parameters', () => {
    expect(
      maskLogString(
        'https://provider.example/validate?api_key=zb-test-key&email=ada@example.com',
      ),
    ).toBe(
      'https://provider.example/validate?api_key=[redacted]&email=[email]',
    );
    expect(maskLogString('https://provider.example/v?APIKEY=zb-test-key')).toBe(
      'https://provider.example/v?APIKEY=[redacted]',
    );
  });

  it('masks ipv6 forms and leaves clock times', () => {
    expect(maskLogString('failed at 10:38:05.')).toBe('failed at 10:38:05.');
    expect(maskLogString('stamp 2026-12-01T10:38:05.540Z done')).toBe(
      'stamp 2026-12-01T10:38:05.540Z done',
    );
    expect(maskLogString('2026-12-01T10:38:05Z')).toBe('2026-12-01T10:38:05Z');
    expect(maskLogString('2001:0db8:85a3:0000:0000:8a2e:0370:7334')).toBe(
      '[ip]',
    );
    expect(maskLogString('from 2001:db8::1 end')).toBe('from [ip] end');
    expect(maskLogString('::ffff:192.0.2.1')).toBe('[ip]');
    expect(maskLogString('::1')).toBe('[ip]');
  });
});
