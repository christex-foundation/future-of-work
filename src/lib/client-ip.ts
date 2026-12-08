import { isIP } from 'node:net';

import logger from '@/lib/server/log';

type HeaderBag =
  | { readonly get: (name: string) => string | null }
  | Readonly<Record<string, string | readonly string[] | undefined>>;

export interface ClientIpSource {
  readonly headers: HeaderBag;
  readonly socketAddress: string | undefined;
}

const PROXY_HEADER_NAMES = ['x-real-ip', 'x-forwarded-for'] as const;

type ProxyHeaderName = (typeof PROXY_HEADER_NAMES)[number];

type ClosedReason = 'unset' | 'bad-header' | 'no-peer';

type ClientIpMode =
  | { readonly kind: 'vercel' }
  | { readonly kind: 'closed'; readonly reason: ClosedReason }
  | {
      readonly kind: 'proxy';
      readonly peers: ReadonlySet<string>;
      readonly header: ProxyHeaderName;
    };

const WARNING_KEY = '__futureOfWorkClientIpProxyWarning';

/**
 * Rate-limit key for one request.
 * On Vercel the key is the rightmost `x-vercel-forwarded-for` hop, then
 * `x-real-ip`. Off Vercel a forwarded header is used only for a peer in
 * `TRUSTED_PROXY_IPS`, or when there is no socket and that list is set.
 */
export function clientIp(source: ClientIpSource): string {
  const mode = readClientIpMode(process.env);
  switch (mode.kind) {
    case 'vercel':
      return vercelClientIp(source);
    case 'closed':
      return directAddress(source.socketAddress);
    case 'proxy':
      return proxiedClientIp(source, mode.peers, mode.header);
    default: {
      const exhaustive: never = mode;
      return exhaustive;
    }
  }
}

/**
 * Logs once when this process will not trust a forwarded client address.
 * `src/instrumentation-node.ts` calls this on Node boot.
 */
export function warnIfClientIpHeadersUntrusted(): void {
  const mode = readClientIpMode(process.env);
  if (mode.kind !== 'closed') {
    return;
  }
  const store = globalThis as typeof globalThis & Record<string, boolean>;
  if (store[WARNING_KEY] === true) {
    return;
  }
  store[WARNING_KEY] = true;
  logger.warn(closedWarning(mode.reason));
}

function readClientIpMode(env: NodeJS.ProcessEnv): ClientIpMode {
  if (env.VERCEL === '1') {
    return { kind: 'vercel' };
  }
  const rawIps = env.TRUSTED_PROXY_IPS;
  if (rawIps === undefined || rawIps.trim().length === 0) {
    return { kind: 'closed', reason: 'unset' };
  }
  const header = parseProxyHeader(env.TRUSTED_PROXY_HEADER);
  if (header === undefined) {
    return { kind: 'closed', reason: 'bad-header' };
  }
  const peers = parsePeers(rawIps);
  if (peers === undefined) {
    return { kind: 'closed', reason: 'no-peer' };
  }
  return { kind: 'proxy', peers, header };
}

function parseProxyHeader(
  raw: string | undefined,
): ProxyHeaderName | undefined {
  if (raw === undefined || raw.trim().length === 0) {
    return 'x-real-ip';
  }
  const name = raw.trim().toLowerCase();
  if (name === 'x-real-ip' || name === 'x-forwarded-for') {
    return name;
  }
  return undefined;
}

function parsePeers(raw: string): ReadonlySet<string> | undefined {
  const peers = new Set<string>();
  for (const part of raw.split(',')) {
    if (part.trim().length === 0) {
      continue;
    }
    const ip = canonicalIp(part);
    if (ip === undefined) {
      return undefined;
    }
    peers.add(ip);
  }
  if (peers.size === 0) {
    return undefined;
  }
  return peers;
}

function proxiedClientIp(
  source: ClientIpSource,
  peers: ReadonlySet<string>,
  header: ProxyHeaderName,
): string {
  const peer = observedPeer(source.socketAddress);
  if (peer !== undefined && !peers.has(peer)) {
    return peer;
  }
  const headerValue = readProxyHeader(source.headers, header);
  const client = headerValue === undefined ? undefined : singleIp(headerValue);
  if (client !== undefined) {
    return client;
  }
  if (peer !== undefined) {
    return peer;
  }
  return 'unknown';
}

function vercelClientIp(source: ClientIpSource): string {
  const forwarded = readHeader(source.headers, 'x-vercel-forwarded-for');
  const edgeHop = rightmostHop(forwarded);
  if (edgeHop !== undefined) {
    return edgeHop;
  }
  const realIp = readHeader(source.headers, 'x-real-ip')?.trim();
  if (realIp !== undefined && realIp.length > 0) {
    return realIp;
  }
  return 'unknown';
}

function directAddress(socketAddress: string | undefined): string {
  return observedPeer(socketAddress) ?? 'unknown';
}

function observedPeer(socketAddress: string | undefined): string | undefined {
  const trimmed = socketAddress?.trim() ?? '';
  if (trimmed.length === 0) {
    return undefined;
  }
  return canonicalIp(trimmed) ?? trimmed;
}

function singleIp(value: string): string | undefined {
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.includes(',')) {
    return undefined;
  }
  return canonicalIp(trimmed);
}

function canonicalIp(value: string): string | undefined {
  const trimmed = value.trim().toLowerCase();
  if (trimmed.length === 0) {
    return undefined;
  }
  const bare =
    trimmed.startsWith('[') && trimmed.endsWith(']')
      ? trimmed.slice(1, -1)
      : trimmed;
  const mappedPrefix = '::ffff:';
  if (bare.startsWith(mappedPrefix)) {
    const mapped = bare.slice(mappedPrefix.length);
    if (isIP(mapped) === 4) {
      return mapped;
    }
  }
  const version = isIP(bare);
  if (version === 4 || version === 6) {
    return bare;
  }
  return undefined;
}

function closedWarning(reason: ClosedReason): string {
  switch (reason) {
    case 'unset':
      return 'TRUSTED_PROXY_IPS is unset. Forwarded client IP headers are not trusted off Vercel. Rate limit keys use the socket address, or unknown when the request has no socket.';
    case 'bad-header':
      return 'TRUSTED_PROXY_HEADER must be x-real-ip or x-forwarded-for. Forwarded client IP headers are not trusted.';
    case 'no-peer':
      return 'TRUSTED_PROXY_IPS must be a comma-separated list of addresses. Forwarded client IP headers are not trusted.';
    default: {
      const exhaustive: never = reason;
      return exhaustive;
    }
  }
}

function readProxyHeader(headers: HeaderBag, name: string): string | undefined {
  if ('get' in headers && typeof headers.get === 'function') {
    return readHeader(headers, name);
  }
  const record = headers as Readonly<
    Record<string, string | readonly string[] | undefined>
  >;
  const value = record[name] ?? record[name.toLowerCase()];
  if (Array.isArray(value)) {
    if (value.length !== 1) {
      return undefined;
    }
    const only = value[0];
    return typeof only === 'string' ? only : undefined;
  }
  return readHeader(headers, name);
}

function readHeader(headers: HeaderBag, name: string): string | undefined {
  if ('get' in headers && typeof headers.get === 'function') {
    const value = headers.get(name);
    return value === null ? undefined : value;
  }
  const record = headers as Readonly<
    Record<string, string | readonly string[] | undefined>
  >;
  const value = record[name] ?? record[name.toLowerCase()];
  if (typeof value === 'string') {
    return value;
  }
  if (Array.isArray(value)) {
    const first = value[0];
    return typeof first === 'string' ? first : undefined;
  }
  return undefined;
}

function rightmostHop(value: string | undefined): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  const hops = value.split(',');
  const last = hops[hops.length - 1]?.trim();
  if (last === undefined || last.length === 0) {
    return undefined;
  }
  return last;
}
