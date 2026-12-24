// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

import { EventEmitter } from 'node:events';
import type {
  IncomingMessage,
  OutgoingHttpHeaders,
  RequestOptions,
} from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
});

const dns = vi.hoisted(() => ({
  answers: [] as Array<ReadonlyArray<{ address: string; family: number }>>,
  calls: 0,
}));

type CapturedRequest = {
  readonly host: string | undefined;
  readonly family: number | undefined;
  readonly servername: string | undefined;
  readonly headerHost: string | undefined;
  readonly cookie: string | undefined;
  readonly path: string | undefined;
  readonly method: string | undefined;
  body: Buffer | undefined;
  readonly contentLength: string | undefined;
};

type ScriptedReply = {
  readonly status: number;
  readonly headers: Record<string, string>;
  readonly body: string | Buffer;
  readonly hang?: boolean;
};

const sockets = vi.hoisted(() => ({
  requests: [] as CapturedRequest[],
  replies: [] as ScriptedReply[],
}));

function fakeIncoming(
  statusCode: number,
  headers: Record<string, string>,
  body: Buffer,
): IncomingMessage {
  const incoming = new EventEmitter() as IncomingMessage;
  incoming.statusCode = statusCode;
  incoming.headers = headers;
  incoming.resume = () => incoming;
  incoming.destroy = () => incoming;
  queueMicrotask(() => {
    incoming.emit('data', body);
    incoming.emit('end');
  });
  return incoming;
}

function headerValue(
  headers: RequestOptions['headers'],
  name: string,
): string | undefined {
  if (!headers || Array.isArray(headers)) return undefined;
  const value = (headers as OutgoingHttpHeaders)[name];
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    const first = value[0];
    return typeof first === 'string' ? first : undefined;
  }
  return undefined;
}

function fakeClientRequest(
  options: RequestOptions & { readonly servername?: string },
  callback?: (response: IncomingMessage) => void,
) {
  sockets.requests.push({
    host: options.host ?? undefined,
    family: options.family,
    servername: options.servername,
    headerHost: headerValue(options.headers, 'host'),
    cookie: headerValue(options.headers, 'cookie'),
    path: options.path ?? undefined,
    method: options.method,
    body: undefined,
    contentLength: headerValue(options.headers, 'content-length'),
  });
  const request = new EventEmitter() as EventEmitter & {
    end: (chunk?: unknown) => void;
    destroy: () => void;
  };
  request.end = (chunk?: unknown) => {
    const last = sockets.requests[sockets.requests.length - 1];
    if (last && typeof chunk === 'string') {
      last.body = Buffer.from(chunk);
    } else if (last && chunk instanceof Uint8Array) {
      last.body = Buffer.from(chunk);
    }
    const reply = sockets.replies.shift() ?? {
      status: 200,
      headers: { 'content-type': 'application/json' },
      body: '{}',
    };
    if (reply.hang) {
      options.signal?.addEventListener('abort', () => {
        request.emit(
          'error',
          Object.assign(new Error('aborted'), { code: 'ABORT_ERR' }),
        );
      });
      return;
    }
    const body =
      typeof reply.body === 'string' ? Buffer.from(reply.body) : reply.body;
    callback?.(fakeIncoming(reply.status, reply.headers, body));
  };
  request.destroy = () => undefined;
  return request;
}

vi.mock('node:dns/promises', () => ({
  lookup: async () => {
    const answer =
      dns.answers[dns.calls] ?? dns.answers[dns.answers.length - 1];
    dns.calls += 1;
    if (!answer) {
      throw new Error('no dns answer configured');
    }
    return answer;
  },
}));

vi.mock('node:https', () => ({
  request: (
    options: RequestOptions,
    callback?: (response: IncomingMessage) => void,
  ) => fakeClientRequest(options, callback),
}));

vi.mock('node:http', () => ({
  request: (
    options: RequestOptions,
    callback?: (response: IncomingMessage) => void,
  ) => fakeClientRequest(options, callback),
}));

import { isPrivateIp, safeFetch } from '.';

const JUPITER = { allowHosts: ['api.jup.ag'] } as const;

describe('safeFetch', () => {
  beforeEach(() => {
    dns.answers = [[{ address: '1.1.1.1', family: 4 }]];
    dns.calls = 0;
    sockets.requests = [];
    sockets.replies = [];
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects userinfo in the URL', async () => {
    await expect(
      safeFetch('https://user:pass@api.jup.ag/price/v3', JUPITER),
    ).rejects.toThrow('credentials are not allowed');
    expect(sockets.requests).toHaveLength(0);
  });

  it('rejects a trailing-dot host', async () => {
    await expect(
      safeFetch('https://api.jup.ag./price/v3', JUPITER),
    ).rejects.toThrow('host is not allowed');
    expect(sockets.requests).toHaveLength(0);
  });

  it('rejects port 8443', async () => {
    await expect(
      safeFetch('https://api.jup.ag:8443/price/v3', JUPITER),
    ).rejects.toThrow('port is not allowed');
    expect(sockets.requests).toHaveLength(0);
  });

  it('rejects a private IPv4 resolution', async () => {
    dns.answers = [[{ address: '10.1.1.1', family: 4 }]];
    await expect(
      safeFetch('https://api.jup.ag/price/v3', JUPITER),
    ).rejects.toThrow('URL is not allowed');
    expect(sockets.requests).toHaveLength(0);
  });

  it('rejects a loopback resolution', async () => {
    dns.answers = [[{ address: '127.0.0.1', family: 4 }]];
    await expect(
      safeFetch('https://api.jup.ag/price/v3', JUPITER),
    ).rejects.toThrow('URL is not allowed');
    expect(sockets.requests).toHaveLength(0);
  });

  it('rejects an IPv4-mapped IPv6 loopback resolution', async () => {
    dns.answers = [[{ address: '::ffff:127.0.0.1', family: 6 }]];
    await expect(
      safeFetch('https://api.jup.ag/price/v3', JUPITER),
    ).rejects.toThrow('URL is not allowed');
    expect(sockets.requests).toHaveLength(0);
  });

  it('times out when the upstream does not respond', async () => {
    sockets.replies = [{ status: 200, headers: {}, body: '{}', hang: true }];
    await expect(
      safeFetch('https://api.jup.ag/price/v3', {
        ...JUPITER,
        timeoutMs: 20,
      }),
    ).rejects.toThrow();
  });

  it('rejects a body over the size cap', async () => {
    sockets.replies = [
      {
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: 'x'.repeat(64),
      },
    ];
    await expect(
      safeFetch('https://api.jup.ag/price/v3', {
        ...JUPITER,
        maxResponseBytes: 8,
      }),
    ).rejects.toThrow('Response is too large');
  });

  it('errors on a redirect instead of following it', async () => {
    sockets.replies = [
      {
        status: 302,
        headers: { location: 'https://evil.example/steal' },
        body: '',
      },
    ];
    await expect(
      safeFetch('https://api.jup.ag/price/v3', JUPITER),
    ).rejects.toThrow('redirect');
    expect(sockets.requests).toHaveLength(1);
    expect(sockets.requests[0]?.host).toBe('1.1.1.1');
    expect(sockets.requests[0]?.servername).toBe('api.jup.ag');
  });

  it('rejects CGNAT 100.64.0.1', async () => {
    dns.answers = [[{ address: '100.64.0.1', family: 4 }]];
    await expect(
      safeFetch('https://api.jup.ag/price/v3', JUPITER),
    ).rejects.toThrow('URL is not allowed');
    expect(sockets.requests).toHaveLength(0);
  });

  it('rejects metadata 169.254.169.254', async () => {
    dns.answers = [[{ address: '169.254.169.254', family: 4 }]];
    await expect(
      safeFetch('https://api.jup.ag/price/v3', JUPITER),
    ).rejects.toThrow('URL is not allowed');
    expect(sockets.requests).toHaveLength(0);
  });

  it('rejects an http URL', async () => {
    await expect(
      safeFetch('http://api.jup.ag/price/v3', JUPITER),
    ).rejects.toThrow('https only');
    expect(sockets.requests).toHaveLength(0);
  });

  it('rejects an allowHosts suffix bypass', async () => {
    await expect(
      safeFetch('https://evil.api.jup.ag/price/v3', JUPITER),
    ).rejects.toThrow('host is not allowed');
    expect(sockets.requests).toHaveLength(0);
  });

  it('rejects IPv4-compatible loopback [::127.0.0.1]', async () => {
    dns.answers = [[{ address: '::127.0.0.1', family: 6 }]];
    await expect(
      safeFetch('https://api.jup.ag/price/v3', JUPITER),
    ).rejects.toThrow('URL is not allowed');
    expect(sockets.requests).toHaveLength(0);
  });

  it('rejects IPv4-compatible loopback [::7f00:1]', async () => {
    dns.answers = [[{ address: '::7f00:1', family: 6 }]];
    await expect(
      safeFetch('https://api.jup.ag/price/v3', JUPITER),
    ).rejects.toThrow('URL is not allowed');
    expect(sockets.requests).toHaveLength(0);
  });

  it('rejects NAT64 loopback [64:ff9b::7f00:1]', async () => {
    dns.answers = [[{ address: '64:ff9b::7f00:1', family: 6 }]];
    await expect(
      safeFetch('https://api.jup.ag/price/v3', JUPITER),
    ).rejects.toThrow('URL is not allowed');
    expect(sockets.requests).toHaveLength(0);
  });

  it('rejects NAT64 metadata [64:ff9b::a9fe:a9fe]', async () => {
    dns.answers = [[{ address: '64:ff9b::a9fe:a9fe', family: 6 }]];
    await expect(
      safeFetch('https://api.jup.ag/price/v3', JUPITER),
    ).rejects.toThrow('URL is not allowed');
    expect(sockets.requests).toHaveLength(0);
  });

  it('rejects 6to4 loopback [2002:7f00:1::]', async () => {
    dns.answers = [[{ address: '2002:7f00:1::', family: 6 }]];
    await expect(
      safeFetch('https://api.jup.ag/price/v3', JUPITER),
    ).rejects.toThrow('URL is not allowed');
    expect(sockets.requests).toHaveLength(0);
  });

  it('rejects a scoped IPv6 DNS answer', async () => {
    dns.answers = [[{ address: 'fe80::1%eth0', family: 6 }]];
    await expect(
      safeFetch('https://api.jup.ag/price/v3', JUPITER),
    ).rejects.toThrow('URL is not allowed');
    expect(sockets.requests).toHaveLength(0);
  });

  it('does not classify a public NAT64 embedding as private', () => {
    expect(isPrivateIp('64:ff9b::808:808')).toBe(false);
    expect(isPrivateIp('[64:ff9b::808:808]')).toBe(false);
  });

  it('does not forward a Cookie header by default', async () => {
    const response = await safeFetch('https://api.jup.ag/price/v3', {
      ...JUPITER,
      headers: { 'x-api-key': 'test-key' },
    });
    expect(response.status).toBe(200);
    expect(sockets.requests).toHaveLength(1);
    expect(sockets.requests[0]?.cookie).toBeUndefined();
    expect(sockets.requests[0]?.headerHost).toBe('api.jup.ag');
    expect(sockets.requests[0]?.servername).toBe('api.jup.ag');
    expect(sockets.requests[0]?.method).toBe('GET');
    expect(sockets.requests[0]?.body).toBeUndefined();
  });

  it('sends POST with the JSON body instead of GET', async () => {
    sockets.replies = [
      {
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: '{"success":true}',
      },
    ];
    const payload = JSON.stringify({ email_address: 'qa@example.com' });
    const response = await safeFetch(
      'https://api.privy.io/v1/users/did:privy:admin1/mfa/email/enrollment/init',
      {
        allowHosts: ['api.privy.io'],
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
      },
    );
    expect(response.status).toBe(200);
    expect(sockets.requests).toHaveLength(1);
    expect(sockets.requests[0]?.method).toBe('POST');
    expect(sockets.requests[0]?.path).toBe(
      '/v1/users/did:privy:admin1/mfa/email/enrollment/init',
    );
    expect(sockets.requests[0]?.body?.toString()).toBe(payload);
    expect(sockets.requests[0]?.contentLength).toBe(
      String(Buffer.byteLength(payload)),
    );
  });

  it('rejects methods other than GET and POST', async () => {
    await expect(
      safeFetch('https://api.jup.ag/price/v3', {
        ...JUPITER,
        method: 'PUT',
      }),
    ).rejects.toThrow('method is not allowed');
    expect(sockets.requests).toHaveLength(0);
  });

  it('rejects GET with a body', async () => {
    await expect(
      safeFetch('https://api.jup.ag/price/v3', {
        ...JUPITER,
        method: 'GET',
        body: '{}',
      }),
    ).rejects.toThrow('GET must not have a body');
    expect(sockets.requests).toHaveLength(0);
  });
});
