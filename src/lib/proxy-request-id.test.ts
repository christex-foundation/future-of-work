import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';

import { proxy } from '@/proxy';

import { acceptedRequestId } from './request-id';

describe('proxy request id', () => {
  it('echoes a sane incoming token on the response', () => {
    const request = new NextRequest('https://example.com/api/healthz', {
      headers: { 'x-request-id': 'abc12345' },
    });

    const response = proxy(request);

    expect(response.headers.get('x-request-id')).toBe('abc12345');
    expect(response.headers.get('x-middleware-request-x-request-id')).toBe(
      'abc12345',
    );
    expect(response.headers.get('content-security-policy')).toContain(
      "default-src 'self'",
    );
  });

  it('replaces an unusable token and echoes the replacement', () => {
    const request = new NextRequest('https://example.com/api/healthz', {
      headers: { 'x-request-id': 'bad id' },
    });

    const response = proxy(request);
    const echoed = response.headers.get('x-request-id');

    expect(echoed).not.toBe('bad id');
    expect(acceptedRequestId(echoed)).toBe(echoed);
    expect(response.headers.get('x-middleware-request-x-request-id')).toBe(
      echoed,
    );
  });
});
