import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { clientIp, warnIfClientIpHeadersUntrusted } from './client-ip';
import logger from '@/lib/server/log';

const originalVercel = process.env.VERCEL;
const originalTrustedIps = process.env.TRUSTED_PROXY_IPS;
const originalTrustedHeader = process.env.TRUSTED_PROXY_HEADER;

function restoreEnv(name: string, value: string | undefined): void {
  if (value === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
}

afterEach(() => {
  restoreEnv('VERCEL', originalVercel);
  restoreEnv('TRUSTED_PROXY_IPS', originalTrustedIps);
  restoreEnv('TRUSTED_PROXY_HEADER', originalTrustedHeader);
});

const forgedHeaders = {
  'x-forwarded-for': '203.0.113.9, 198.51.100.4',
  'x-vercel-forwarded-for': '203.0.113.9',
  'x-real-ip': '203.0.113.50',
} as const;

describe('clientIp', () => {
  it('ignores a spoofed x-forwarded-for off Vercel', () => {
    delete process.env.VERCEL;
    delete process.env.TRUSTED_PROXY_IPS;

    expect(
      clientIp({
        headers: forgedHeaders,
        socketAddress: '10.0.0.8',
      }),
    ).toBe('10.0.0.8');
  });

  it('uses the first x-vercel-forwarded-for hop on Vercel and ignores x-forwarded-for', () => {
    process.env.VERCEL = '1';
    process.env.TRUSTED_PROXY_IPS = '10.0.0.8';

    expect(
      clientIp({
        headers: {
          'x-forwarded-for': '203.0.113.9',
          'x-vercel-forwarded-for': '203.0.113.9, 198.51.100.20',
          'x-real-ip': '203.0.113.50',
        },
        socketAddress: '10.0.0.8',
      }),
    ).toBe('203.0.113.9');
  });

  it('ignores a spoofed x-real-ip on Vercel when the vercel header is absent', () => {
    process.env.VERCEL = '1';
    delete process.env.TRUSTED_PROXY_IPS;

    expect(
      clientIp({
        headers: {
          'x-forwarded-for': '203.0.113.9',
          'x-real-ip': '198.51.100.7',
        },
        socketAddress: '10.0.0.8',
      }),
    ).toBe('unknown');
  });

  it('uses unknown on Vercel when the first hop is not an IP', () => {
    process.env.VERCEL = '1';

    expect(
      clientIp({
        headers: {
          'x-vercel-forwarded-for': 'not-an-ip, 203.0.113.9',
          'x-real-ip': '198.51.100.7',
        },
        socketAddress: undefined,
      }),
    ).toBe('unknown');
  });

  it('keeps one unknown bucket for two spoofed x-real-ip values on Vercel', () => {
    process.env.VERCEL = '1';

    const first = clientIp({
      headers: { 'x-real-ip': '203.0.113.1' },
      socketAddress: undefined,
    });
    const second = clientIp({
      headers: { 'x-real-ip': '203.0.113.2' },
      socketAddress: undefined,
    });

    expect(first).toBe('unknown');
    expect(second).toBe(first);
  });

  it('keys each client from x-real-ip when the socket is a trusted proxy', () => {
    delete process.env.VERCEL;
    process.env.TRUSTED_PROXY_IPS = '127.0.0.1, 10.0.0.8';
    delete process.env.TRUSTED_PROXY_HEADER;

    const first = clientIp({
      headers: {
        'x-forwarded-for': '198.51.100.4',
        'x-real-ip': '203.0.113.9',
      },
      socketAddress: '10.0.0.8',
    });
    const second = clientIp({
      headers: {
        'x-forwarded-for': '203.0.113.9',
        'x-real-ip': '203.0.113.10',
      },
      socketAddress: '::ffff:10.0.0.8',
    });

    expect(first).toBe('203.0.113.9');
    expect(second).toBe('203.0.113.10');
    expect(first).not.toBe(second);
  });

  it('reads x-forwarded-for only when that header is selected', () => {
    delete process.env.VERCEL;
    process.env.TRUSTED_PROXY_IPS = '10.0.0.8';
    process.env.TRUSTED_PROXY_HEADER = 'X-Forwarded-For';

    expect(
      clientIp({
        headers: {
          'x-forwarded-for': '203.0.113.9',
          'x-real-ip': '198.51.100.7',
        },
        socketAddress: '10.0.0.8',
      }),
    ).toBe('203.0.113.9');
  });

  it('keeps the socket when an untrusted peer sends forged headers', () => {
    delete process.env.VERCEL;
    process.env.TRUSTED_PROXY_IPS = '192.0.2.10';

    expect(
      clientIp({
        headers: forgedHeaders,
        socketAddress: '10.0.0.8',
      }),
    ).toBe('10.0.0.8');
  });

  it('keeps the socket when the trusted proxy sends the header twice', () => {
    delete process.env.VERCEL;
    process.env.TRUSTED_PROXY_IPS = '10.0.0.8';

    expect(
      clientIp({
        headers: {
          'x-real-ip': ['203.0.113.9', '198.51.100.4'],
        },
        socketAddress: '10.0.0.8',
      }),
    ).toBe('10.0.0.8');
  });

  it('keeps the socket when the trusted proxy sends a header list', () => {
    delete process.env.VERCEL;
    process.env.TRUSTED_PROXY_IPS = '10.0.0.8';

    expect(
      clientIp({
        headers: {
          'x-real-ip': '203.0.113.9, 198.51.100.4',
        },
        socketAddress: '10.0.0.8',
      }),
    ).toBe('10.0.0.8');
  });

  it('keeps the socket when the proxy header name is not allowed', () => {
    delete process.env.VERCEL;
    process.env.TRUSTED_PROXY_IPS = '10.0.0.8';
    process.env.TRUSTED_PROXY_HEADER = 'x-client-ip';

    expect(
      clientIp({
        headers: forgedHeaders,
        socketAddress: '10.0.0.8',
      }),
    ).toBe('10.0.0.8');
  });

  it('keeps the socket when TRUSTED_PROXY_IPS has no address', () => {
    delete process.env.VERCEL;
    process.env.TRUSTED_PROXY_IPS = 'not-an-ip';

    expect(
      clientIp({
        headers: forgedHeaders,
        socketAddress: '10.0.0.8',
      }),
    ).toBe('10.0.0.8');
  });

  it('keeps the socket when one listed proxy address is not an address', () => {
    delete process.env.VERCEL;
    process.env.TRUSTED_PROXY_IPS = '10.0.0.8, not-an-ip';

    expect(
      clientIp({
        headers: forgedHeaders,
        socketAddress: '10.0.0.8',
      }),
    ).toBe('10.0.0.8');
  });

  it('keys an App Router request from the proxy header when a proxy is configured', () => {
    delete process.env.VERCEL;
    process.env.TRUSTED_PROXY_IPS = '127.0.0.1';

    expect(
      clientIp({
        headers: new Headers({
          'x-forwarded-for': '198.51.100.4',
          'x-real-ip': '203.0.113.9',
        }),
        socketAddress: undefined,
      }),
    ).toBe('203.0.113.9');
  });

  it('keys an App Router request as unknown when proxy config is unset', () => {
    delete process.env.VERCEL;
    delete process.env.TRUSTED_PROXY_IPS;
    process.env.TRUSTED_PROXY_IPS = '';

    expect(
      clientIp({
        headers: forgedHeaders,
        socketAddress: undefined,
      }),
    ).toBe('unknown');
  });

  it('does not pick a hop from an App Router header list', () => {
    delete process.env.VERCEL;
    process.env.TRUSTED_PROXY_IPS = '127.0.0.1';

    expect(
      clientIp({
        headers: {
          'x-real-ip': '203.0.113.9, 198.51.100.4',
        },
        socketAddress: undefined,
      }),
    ).toBe('unknown');
  });

  it('keeps the socket when the trusted proxy omits the client header', () => {
    delete process.env.VERCEL;
    process.env.TRUSTED_PROXY_IPS = '10.0.0.8';

    expect(
      clientIp({
        headers: {},
        socketAddress: '10.0.0.8',
      }),
    ).toBe('10.0.0.8');
  });
});

describe('warnIfClientIpHeadersUntrusted', () => {
  beforeEach(() => {
    Reflect.deleteProperty(globalThis, '__futureOfWorkClientIpProxyWarning');
    vi.spyOn(logger, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('warns once when proxy config is unset', async () => {
    delete process.env.VERCEL;
    delete process.env.TRUSTED_PROXY_IPS;

    warnIfClientIpHeadersUntrusted();
    warnIfClientIpHeadersUntrusted();
    vi.resetModules();
    const reloaded = await import('./client-ip');
    reloaded.warnIfClientIpHeadersUntrusted();

    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(String(vi.mocked(logger.warn).mock.calls[0]?.[0])).toMatch(
      /TRUSTED_PROXY_IPS is unset/,
    );
  });

  it('does not warn on Vercel or when the proxy list is usable', () => {
    process.env.VERCEL = '1';
    delete process.env.TRUSTED_PROXY_IPS;
    warnIfClientIpHeadersUntrusted();

    delete process.env.VERCEL;
    process.env.TRUSTED_PROXY_IPS = '127.0.0.1';
    delete process.env.TRUSTED_PROXY_HEADER;
    warnIfClientIpHeadersUntrusted();

    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('warns when the header name or the proxy list is unusable', () => {
    delete process.env.VERCEL;
    process.env.TRUSTED_PROXY_IPS = '127.0.0.1';
    process.env.TRUSTED_PROXY_HEADER = 'x-client-ip';
    warnIfClientIpHeadersUntrusted();

    Reflect.deleteProperty(globalThis, '__futureOfWorkClientIpProxyWarning');
    process.env.TRUSTED_PROXY_IPS = 'not-an-ip';
    delete process.env.TRUSTED_PROXY_HEADER;
    warnIfClientIpHeadersUntrusted();

    expect(logger.warn).toHaveBeenCalledTimes(2);
    expect(String(vi.mocked(logger.warn).mock.calls[0]?.[0])).toMatch(
      /TRUSTED_PROXY_HEADER must be/,
    );
    expect(String(vi.mocked(logger.warn).mock.calls[1]?.[0])).toMatch(
      /comma-separated list of addresses/,
    );
  });
});
