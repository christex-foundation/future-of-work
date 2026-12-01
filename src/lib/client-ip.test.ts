import { afterEach, describe, expect, it } from 'vitest';

import { clientIp, socketAddressOf } from './client-ip';

const originalVercel = process.env.VERCEL;

afterEach(() => {
  if (originalVercel === undefined) {
    delete process.env.VERCEL;
  } else {
    process.env.VERCEL = originalVercel;
  }
});

describe('clientIp', () => {
  it('uses the request socket off Vercel and ignores a spoofed x-forwarded-for', () => {
    delete process.env.VERCEL;
    const request = {
      headers: {
        'x-forwarded-for': '203.0.113.9',
        'x-real-ip': '203.0.113.8',
      },
      socket: { remoteAddress: '::ffff:127.0.0.1' },
    };

    expect(
      clientIp({
        headers: request.headers,
        socketAddress: socketAddressOf(request),
      }),
    ).toBe('::ffff:127.0.0.1');
  });

  it('ignores a spoofed x-forwarded-for off Vercel', () => {
    delete process.env.VERCEL;

    expect(
      clientIp({
        headers: {
          'x-forwarded-for': '203.0.113.9, 198.51.100.4',
          'x-vercel-forwarded-for': '203.0.113.9',
          'x-real-ip': '203.0.113.9',
        },
        socketAddress: '10.0.0.8',
      }),
    ).toBe('10.0.0.8');
  });

  it('uses the edge hop on Vercel and ignores x-forwarded-for', () => {
    process.env.VERCEL = '1';

    expect(
      clientIp({
        headers: {
          'x-forwarded-for': '203.0.113.9',
          'x-vercel-forwarded-for': '203.0.113.9, 198.51.100.20',
        },
        socketAddress: '10.0.0.8',
      }),
    ).toBe('198.51.100.20');
  });

  it('uses x-real-ip on Vercel when the vercel header is absent', () => {
    process.env.VERCEL = '1';

    expect(
      clientIp({
        headers: {
          'x-forwarded-for': '203.0.113.9',
          'x-real-ip': '198.51.100.7',
        },
        socketAddress: '10.0.0.8',
      }),
    ).toBe('198.51.100.7');
  });
});
