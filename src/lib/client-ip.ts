type HeaderBag =
  | { readonly get: (name: string) => string | null }
  | Readonly<Record<string, string | readonly string[] | undefined>>;

export interface ClientIpSource {
  readonly headers: HeaderBag;
  readonly socketAddress: string | undefined;
}

/**
 * On Vercel, the client address is `x-vercel-forwarded-for` (rightmost hop,
 * the one the edge appended), then `x-real-ip`. `x-forwarded-for` is ignored.
 * Off Vercel, the address is the socket. A client-supplied forwarded header
 * is not trusted there.
 */
export function socketAddressOf(request: object): string | undefined {
  const withSocket = request as {
    readonly socket?: { readonly remoteAddress?: string | null };
  };
  const address = withSocket.socket?.remoteAddress;
  if (typeof address !== 'string') {
    return undefined;
  }
  const trimmed = address.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function clientIp(source: ClientIpSource): string {
  if (process.env.VERCEL === '1') {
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

  const socket = source.socketAddress?.trim();
  if (socket !== undefined && socket.length > 0) {
    return socket;
  }
  return 'unknown';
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
