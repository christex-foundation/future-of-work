import { describe, expect, it } from 'vitest';

import {
  acceptedRequestId,
  requestIdFromHeader,
  requestIdFromNodeHeader,
} from './request-id';

const TOKEN = /^[A-Za-z0-9._-]+$/;

describe('acceptedRequestId', () => {
  it('keeps a uuid', () => {
    expect(acceptedRequestId('6ba7b810-9dad-11d1-80b4-00c04fd430c8')).toBe(
      '6ba7b810-9dad-11d1-80b4-00c04fd430c8',
    );
  });

  it('trims a token and rejects a short, long, or punctuated value', () => {
    expect(acceptedRequestId('  abcdef12  ')).toBe('abcdef12');
    expect(acceptedRequestId('abcdef1')).toBeNull();
    expect(acceptedRequestId('a'.repeat(129))).toBeNull();
    expect(acceptedRequestId('bad id!!')).toBeNull();
    expect(acceptedRequestId('line\nbreak')).toBeNull();
    expect(acceptedRequestId('a,b,cdef')).toBeNull();
    expect(acceptedRequestId(null)).toBeNull();
    expect(acceptedRequestId(undefined)).toBeNull();
    expect(acceptedRequestId('')).toBeNull();
  });
});

describe('requestIdFromHeader', () => {
  it('reuses a sane token', () => {
    expect(requestIdFromHeader('trace_id.1')).toBe('trace_id.1');
  });

  it('generates a token when the header is unusable', () => {
    const generated = requestIdFromHeader('not a token');
    expect(generated).not.toBe('not a token');
    expect(generated).toMatch(TOKEN);
    expect(acceptedRequestId(generated)).toBe(generated);
  });

  it('uses the first node header value', () => {
    expect(requestIdFromNodeHeader(['abcdef12', 'other-value'])).toBe(
      'abcdef12',
    );
    expect(requestIdFromNodeHeader(undefined)).toMatch(TOKEN);
  });
});
