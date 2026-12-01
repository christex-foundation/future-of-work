import type { NextApiRequest, NextApiResponse } from 'next';
import { EventEmitter } from 'node:events';
import type {
  IncomingMessage,
  OutgoingHttpHeaders,
  RequestOptions,
} from 'node:http';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.VERCEL;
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
  readonly accept: string | undefined;
};

type ScriptedReply = {
  readonly status: number;
  readonly headers: Record<string, string>;
  readonly body: string;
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
  name: 'host' | 'accept',
): string | undefined {
  if (!headers || Array.isArray(headers)) return undefined;
  const value = (headers as OutgoingHttpHeaders)[name];
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value[0];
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
    accept: headerValue(options.headers, 'accept'),
  });
  const request = new EventEmitter() as EventEmitter & {
    end: () => void;
    destroy: () => void;
  };
  request.end = () => {
    const reply = sockets.replies.shift() ?? {
      status: 200,
      headers: { 'content-type': 'image/png' },
      body: 'png',
    };
    callback?.(
      fakeIncoming(reply.status, reply.headers, Buffer.from(reply.body)),
    );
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

import handler from '@/pages/api/token-icon';
import { safeRemoteFetch } from '@/utils/safeRemoteFetch';

function pagesResponse(): NextApiResponse & {
  statusCode: number;
  body: unknown;
  headers: Record<string, string>;
} {
  const response = {
    statusCode: 0,
    body: undefined as unknown,
    headers: {} as Record<string, string>,
    setHeader(name: string, value: string) {
      this.headers[name] = value;
      return this;
    },
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    end() {
      return this;
    },
    send(body: unknown) {
      this.body = body;
      if (this.statusCode === 0) this.statusCode = 200;
      return this;
    },
  };
  return response as unknown as NextApiResponse & {
    statusCode: number;
    body: unknown;
    headers: Record<string, string>;
  };
}

describe('pinned remote fetch', () => {
  beforeEach(() => {
    dns.answers = [];
    dns.calls = 0;
    sockets.requests = [];
    sockets.replies = [];
  });

  it('connects to the validated address when a later lookup is private', async () => {
    dns.answers = [
      [{ address: '1.1.1.1', family: 4 }],
      [{ address: '127.0.0.1', family: 4 }],
    ];

    const response = await safeRemoteFetch('https://icons.example/icon.png');
    expect(await response.text()).toBe('png');
    expect(dns.calls).toBe(1);
    expect(sockets.requests).toHaveLength(1);
    expect(sockets.requests[0]?.host).toBe('1.1.1.1');
    expect(sockets.requests[0]?.servername).toBe('icons.example');
    expect(sockets.requests[0]?.headerHost).toBe('icons.example');
  });

  it('does not connect when the validated address is private', async () => {
    dns.answers = [[{ address: '10.1.1.1', family: 4 }]];

    await expect(
      safeRemoteFetch('https://icons.example/icon.png'),
    ).rejects.toThrow('URL is not allowed');
    expect(sockets.requests).toHaveLength(0);
  });

  it('proxies a token icon through the pinned address', async () => {
    dns.answers = [[{ address: '1.1.1.1', family: 4 }]];
    const response = pagesResponse();

    await handler(
      {
        method: 'GET',
        query: { url: 'https://icons.example/icon.png' },
      } as unknown as NextApiRequest,
      response,
    );

    expect(response.statusCode).toBe(200);
    expect(response.headers['X-Content-Type-Options']).toBe('nosniff');
    expect(sockets.requests[0]?.host).toBe('1.1.1.1');
    expect(sockets.requests[0]?.servername).toBe('icons.example');
    expect(sockets.requests[0]?.accept).not.toContain('image/svg+xml');
  });

  it('does not follow a redirect onto a private address', async () => {
    dns.answers = [[{ address: '1.1.1.1', family: 4 }]];
    sockets.replies = [
      {
        status: 302,
        headers: { location: 'http://10.0.0.8/secret' },
        body: '',
      },
    ];

    await expect(
      safeRemoteFetch('https://icons.example/start'),
    ).rejects.toThrow('URL is not allowed');
    expect(sockets.requests).toHaveLength(1);
    expect(sockets.requests[0]?.host).toBe('1.1.1.1');
  });

  it('pins an IPv6 address and keeps the original hostname', async () => {
    dns.answers = [[{ address: '2606:4700:4700::1111', family: 6 }]];

    const response = await safeRemoteFetch('https://icons.example/icon.png');
    expect(await response.text()).toBe('png');
    expect(sockets.requests).toHaveLength(1);
    expect(sockets.requests[0]?.host).toBe('2606:4700:4700::1111');
    expect(sockets.requests[0]?.family).toBe(6);
    expect(sockets.requests[0]?.servername).toBe('icons.example');
    expect(sockets.requests[0]?.headerHost).toBe('icons.example');
  });

  it('refuses an SVG body from the icon proxy', async () => {
    dns.answers = [[{ address: '1.1.1.1', family: 4 }]];
    sockets.replies = [
      {
        status: 200,
        headers: { 'content-type': 'image/svg+xml' },
        body: '<svg></svg>',
      },
    ];
    const response = pagesResponse();

    await handler(
      {
        method: 'GET',
        query: { url: 'https://icons.example/icon.svg' },
      } as unknown as NextApiRequest,
      response,
    );

    expect(response.statusCode).toBe(415);
    expect(response.body).toBeUndefined();
  });
});
