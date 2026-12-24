// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

import { lookup } from 'node:dns/promises';
import type { IncomingMessage, OutgoingHttpHeaders } from 'node:http';
import { request as httpRequest } from 'node:http';
import type { RequestOptions } from 'node:https';
import { request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';

const DEFAULT_MAX_REDIRECTS = 3;
const DEFAULT_TIMEOUT_MS = 5000;
const DEFAULT_MAX_RESPONSE_BYTES = 1024 * 1024;
const DEFAULT_MAX_REQUEST_BYTES = 64 * 1024;
const ALLOWED_PORTS = new Set(['', '80', '443']);
const HTTPS_PORTS = new Set(['', '443']);
type SafeHttpMethod = 'GET' | 'POST';

const IPV4_BLOCKED_RANGES: Array<[number, number]> = [
  [0x00000000, 8],
  [0x0a000000, 8],
  [0x64400000, 10],
  [0x7f000000, 8],
  [0xa9fe0000, 16],
  [0xac100000, 12],
  [0xc0000000, 24],
  [0xc0000200, 24],
  [0xc0a80000, 16],
  [0xc6120000, 15],
  [0xc6336400, 24],
  [0xcb007100, 24],
  [0xe0000000, 4],
  [0xf0000000, 4],
];

const IPV6_BLOCKED_RANGES: Array<[bigint, number]> = [
  [0n, 128],
  [1n, 128],
  [0x0100n << 112n, 64],
  [0x20010db8n << 96n, 32],
  [0xfc00n << 112n, 7],
  [0xfe80n << 112n, 10],
  [0xff00n << 112n, 8],
];

export type SafeFetchInit = RequestInit & {
  readonly allowHosts: readonly string[];
  readonly timeoutMs?: number;
  readonly maxResponseBytes?: number;
  readonly next?: { readonly revalidate: number };
};

type SafeRemoteFetchOptions = {
  headers?: HeadersInit;
  maxRedirects?: number;
  timeoutMs?: number;
  maxResponseBytes?: number;
};

type PinnedAddress = {
  readonly address: string;
  readonly family: 4 | 6;
};

type UpstreamResponse = {
  readonly status: number;
  readonly headers: Headers;
  readonly body: Uint8Array | null;
};

const stripIpv6Brackets = (hostname: string): string =>
  hostname.startsWith('[') && hostname.endsWith(']')
    ? hostname.slice(1, -1)
    : hostname;

const parseIpv4 = (address: string): number | null => {
  const parts = address.split('.');
  if (parts.length !== 4) return null;

  return parts.reduce<number | null>((result, part) => {
    const octet = Number(part);
    if (
      result === null ||
      !Number.isInteger(octet) ||
      octet < 0 ||
      octet > 255
    ) {
      return null;
    }

    return ((result << 8) + octet) >>> 0;
  }, 0);
};

const replaceDottedIpv4Tail = (address: string): string | null => {
  const lastColon = address.lastIndexOf(':');
  if (lastColon < 0) return address;

  const tail = address.slice(lastColon + 1);
  if (!tail.includes('.')) return address;

  const ipv4 = parseIpv4(tail);
  if (ipv4 === null) return null;

  const high = ((ipv4 >>> 16) & 0xffff).toString(16);
  const low = (ipv4 & 0xffff).toString(16);
  return `${address.slice(0, lastColon + 1)}${high}:${low}`;
};

const parseIpv6 = (address: string): bigint | null => {
  const normalized = replaceDottedIpv4Tail(address);
  if (normalized === null) return null;

  const compressedParts = normalized.split('::');
  if (compressedParts.length > 2) return null;

  const [head = '', tail = ''] = compressedParts;
  const headParts = head ? head.split(':') : [];
  const tailParts = tail ? tail.split(':') : [];
  const missingParts = 8 - headParts.length - tailParts.length;

  if (missingParts < 0 || (!normalized.includes('::') && missingParts !== 0)) {
    return null;
  }

  const parts = [
    ...headParts,
    ...Array<string>(missingParts).fill('0'),
    ...tailParts,
  ];

  return parts.reduce<bigint | null>((result, part) => {
    if (result === null || !/^[0-9a-f]{1,4}$/i.test(part)) {
      return null;
    }

    return (result << 16n) + BigInt(`0x${part}`);
  }, 0n);
};

const isIpv4InRange = (
  address: number,
  [range, prefix]: [number, number],
): boolean => {
  const mask = (0xffffffff << (32 - prefix)) >>> 0;
  return (address & mask) === (range & mask);
};

const isIpv6InRange = (
  address: bigint,
  [range, prefix]: [bigint, number],
): boolean => {
  const mask = ((1n << BigInt(prefix)) - 1n) << BigInt(128 - prefix);
  return (address & mask) === (range & mask);
};

const isBlockedIpv4 = (ipv4: number): boolean =>
  IPV4_BLOCKED_RANGES.some((range) => isIpv4InRange(ipv4, range));

const trailingIpv4 = (address: bigint): number => Number(address & 0xffffffffn);

const getIpv4FromMappedIpv6 = (address: bigint): number | null => {
  const ipv4MappedPrefix = 0xffffn;
  if (address >> 32n !== ipv4MappedPrefix) return null;

  return trailingIpv4(address);
};

const getIpv4FromCompatibleIpv6 = (address: bigint): number | null => {
  if (address >> 32n !== 0n) return null;
  return trailingIpv4(address);
};

const NAT64_96_PREFIX = 0x64ff9bn << 64n;

const getIpv4FromNat64 = (address: bigint): number | null => {
  if (address >> 32n !== NAT64_96_PREFIX) return null;
  return trailingIpv4(address);
};

const getIpv4From6to4 = (address: bigint): number | null => {
  if (address >> 112n !== 0x2002n) return null;
  return Number((address >> 80n) & 0xffffffffn);
};

const embeddedIpv4 = (address: bigint): number | null =>
  getIpv4FromMappedIpv6(address) ??
  getIpv4FromCompatibleIpv6(address) ??
  getIpv4FromNat64(address) ??
  getIpv4From6to4(address);

export const isPrivateIp = (hostname: string): boolean => {
  const address = stripIpv6Brackets(hostname);
  const ipVersion = isIP(address);

  if (ipVersion === 4) {
    const ipv4 = parseIpv4(address);
    return ipv4 !== null && isBlockedIpv4(ipv4);
  }

  if (ipVersion === 6) {
    const mappedDotted = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(address);
    if (mappedDotted?.[1]) {
      return isPrivateIp(mappedDotted[1]);
    }

    const ipv6 = parseIpv6(address);
    if (ipv6 === null) return true;

    const ipv4 = embeddedIpv4(ipv6);
    if (ipv4 !== null && isBlockedIpv4(ipv4)) {
      return true;
    }

    return IPV6_BLOCKED_RANGES.some((range) => isIpv6InRange(ipv6, range));
  }

  return false;
};

export const isPrivateHost = (hostname: string): boolean => {
  const normalizedHostname = hostname.toLowerCase();
  return (
    normalizedHostname === 'localhost' ||
    normalizedHostname.endsWith('.localhost') ||
    isPrivateIp(hostname)
  );
};

const isRedirect = (status: number): boolean =>
  status === 301 ||
  status === 302 ||
  status === 303 ||
  status === 307 ||
  status === 308;

const requestHeaders = (
  url: URL,
  headers: HeadersInit | undefined,
  body: Buffer | undefined,
): OutgoingHttpHeaders => {
  const outgoing: OutgoingHttpHeaders = { host: url.host };
  if (headers) {
    new Headers(headers).forEach((value, key) => {
      if (key.toLowerCase() === 'host') return;
      outgoing[key] = value;
    });
  }
  if (body !== undefined && outgoing['content-length'] === undefined) {
    outgoing['content-length'] = String(body.byteLength);
  }
  return outgoing;
};

const requestMethod = (method: string | undefined): SafeHttpMethod => {
  const normalized = (method ?? 'GET').toUpperCase();
  if (normalized === 'GET' || normalized === 'POST') {
    return normalized;
  }
  throw new Error('safe-fetch: method is not allowed');
};

const encodeRequestBody = (
  body: BodyInit | null | undefined,
): Buffer | undefined => {
  if (body === undefined || body === null) {
    return undefined;
  }
  if (typeof body === 'string') {
    return Buffer.from(body);
  }
  if (body instanceof Uint8Array) {
    return Buffer.from(body);
  }
  if (body instanceof ArrayBuffer) {
    return Buffer.from(body);
  }
  throw new Error('safe-fetch: request body type is not allowed');
};

const toHeaders = (raw: IncomingMessage['headers']): Headers => {
  const headers = new Headers();
  for (const [key, value] of Object.entries(raw)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const item of value) headers.append(key, item);
      continue;
    }
    headers.set(key, value);
  }
  return headers;
};

export async function resolvePinnedAddress(
  hostname: string,
): Promise<PinnedAddress | null> {
  if (hostname.endsWith('.')) return null;
  if (isPrivateHost(hostname)) return null;

  const literal = stripIpv6Brackets(hostname);
  const literalFamily = isIP(literal);
  if (literalFamily === 4 || literalFamily === 6) {
    return { address: literal, family: literalFamily };
  }

  const records = await lookup(hostname, { all: true });
  if (records.length === 0) return null;
  if (records.some((record) => isPrivateIp(record.address))) return null;

  const chosen = records[0];
  if (!chosen || (chosen.family !== 4 && chosen.family !== 6)) return null;
  return { address: chosen.address, family: chosen.family };
}

export const isSafeRemoteUrl = async (url: URL): Promise<boolean> => {
  if (!['https:', 'http:'].includes(url.protocol)) {
    return false;
  }

  if (url.username || url.password) {
    return false;
  }

  if (!ALLOWED_PORTS.has(url.port)) {
    return false;
  }

  return (await resolvePinnedAddress(url.hostname)) !== null;
};

const pinnedRequest = (
  url: URL,
  pinned: PinnedAddress,
  headers: HeadersInit | undefined,
  signal: AbortSignal,
  maxResponseBytes: number,
  method: SafeHttpMethod,
  body: Buffer | undefined,
): Promise<UpstreamResponse> => {
  const transport = url.protocol === 'https:' ? httpsRequest : httpRequest;
  const port =
    url.port === '' ? (url.protocol === 'https:' ? 443 : 80) : Number(url.port);

  return new Promise((resolve, reject) => {
    let settled = false;
    const fail = (error: Error): void => {
      if (settled) return;
      settled = true;
      reject(error);
    };
    const succeed = (value: UpstreamResponse): void => {
      if (settled) return;
      settled = true;
      resolve(value);
    };

    const options: RequestOptions = {
      host: pinned.address,
      family: pinned.family,
      port,
      method,
      path: `${url.pathname}${url.search}`,
      headers: requestHeaders(url, headers, body),
      signal,
    };
    if (url.protocol === 'https:') {
      options.servername = url.hostname;
    }

    const req = transport(options, (incoming) => {
      const status = incoming.statusCode ?? 0;
      const responseHeaders = toHeaders(incoming.headers);
      if (isRedirect(status)) {
        incoming.resume();
        incoming.on('error', fail);
        incoming.on('end', () => {
          succeed({ status, headers: responseHeaders, body: null });
        });
        return;
      }

      const declaredLength = Number(incoming.headers['content-length']);
      if (
        Number.isFinite(declaredLength) &&
        declaredLength > maxResponseBytes
      ) {
        incoming.destroy();
        fail(new Error('Response is too large'));
        return;
      }

      const chunks: Buffer[] = [];
      let total = 0;
      incoming.on('data', (chunk: Buffer) => {
        total += chunk.byteLength;
        if (total > maxResponseBytes) {
          incoming.destroy();
          fail(new Error('Response is too large'));
          return;
        }
        chunks.push(chunk);
      });
      incoming.on('error', fail);
      incoming.on('end', () => {
        succeed({
          status,
          headers: responseHeaders,
          body: new Uint8Array(Buffer.concat(chunks)),
        });
      });
    });
    req.on('error', fail);
    if (body === undefined) {
      req.end();
    } else {
      req.end(body);
    }
  });
};

const urlIsFetchable = (url: URL): boolean =>
  ['https:', 'http:'].includes(url.protocol) &&
  !url.username &&
  !url.password &&
  ALLOWED_PORTS.has(url.port);

async function pinnedCall(
  url: URL,
  headers: HeadersInit | undefined,
  signal: AbortSignal,
  maxResponseBytes: number,
  method: SafeHttpMethod,
  body: Buffer | undefined,
): Promise<UpstreamResponse> {
  const pinned = await resolvePinnedAddress(url.hostname);
  if (!pinned) {
    throw new Error('URL is not allowed');
  }
  return pinnedRequest(
    url,
    pinned,
    headers,
    signal,
    maxResponseBytes,
    method,
    body,
  );
}

/**
 * Outbound fetch for route handlers. Host must be on `allowHosts`.
 * HTTPS on port 443 only. Pins the resolved IP and does not follow redirects.
 * GET (default) and POST only; POST may send a string or byte body.
 */
export async function safeFetch(
  input: string | URL,
  init: SafeFetchInit,
): Promise<Response> {
  const {
    allowHosts,
    headers,
    method: rawMethod,
    body: rawBody,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    maxResponseBytes = DEFAULT_MAX_RESPONSE_BYTES,
  } = init;
  const url = input instanceof URL ? input : new URL(input);
  if (url.protocol !== 'https:') {
    throw new Error('safe-fetch: https only');
  }
  if (url.username || url.password) {
    throw new Error('safe-fetch: credentials are not allowed');
  }
  if (!HTTPS_PORTS.has(url.port)) {
    throw new Error('safe-fetch: port is not allowed');
  }
  if (url.hostname.endsWith('.')) {
    throw new Error('safe-fetch: host is not allowed');
  }
  if (!allowHosts.includes(url.hostname)) {
    throw new Error('safe-fetch: host is not allowed');
  }

  const method = requestMethod(rawMethod);
  const body = encodeRequestBody(rawBody);
  if (method === 'GET' && body !== undefined) {
    throw new Error('safe-fetch: GET must not have a body');
  }
  if (body !== undefined && body.byteLength > DEFAULT_MAX_REQUEST_BYTES) {
    throw new Error('safe-fetch: request body is too large');
  }

  const abortController = new AbortController();
  const timeout = setTimeout(() => abortController.abort(), timeoutMs);
  try {
    const upstream = await pinnedCall(
      url,
      headers,
      abortController.signal,
      maxResponseBytes,
      method,
      body,
    );
    if (isRedirect(upstream.status)) {
      throw new Error('safe-fetch: redirect');
    }
    return new Response(upstream.body, {
      headers: upstream.headers,
      status: upstream.status,
    });
  } finally {
    clearTimeout(timeout);
  }
}

export const safeRemoteFetch = async (
  input: string | URL,
  options: SafeRemoteFetchOptions = {},
): Promise<Response> => {
  const {
    headers,
    maxRedirects = DEFAULT_MAX_REDIRECTS,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    maxResponseBytes = DEFAULT_MAX_RESPONSE_BYTES,
  } = options;

  let currentUrl = new URL(input);
  const abortController = new AbortController();
  const timeout = setTimeout(() => abortController.abort(), timeoutMs);

  try {
    for (
      let redirectCount = 0;
      redirectCount <= maxRedirects;
      redirectCount++
    ) {
      if (!urlIsFetchable(currentUrl)) {
        throw new Error('URL is not allowed');
      }

      const upstream = await pinnedCall(
        currentUrl,
        headers,
        abortController.signal,
        maxResponseBytes,
        'GET',
        undefined,
      );

      if (!isRedirect(upstream.status)) {
        return new Response(upstream.body, {
          headers: upstream.headers,
          status: upstream.status,
        });
      }

      const location = upstream.headers.get('location');
      if (!location) {
        return new Response(null, {
          headers: upstream.headers,
          status: upstream.status,
        });
      }

      currentUrl = new URL(location, currentUrl);
    }

    throw new Error('Too many redirects');
  } finally {
    clearTimeout(timeout);
  }
};
