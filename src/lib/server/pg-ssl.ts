export const PG_POOL_MAX = 5;

export type PgSsl = false | { readonly rejectUnauthorized: true };

export type PgAdapterConfig = {
  readonly connectionString: string | undefined;
  readonly max: typeof PG_POOL_MAX;
  readonly ssl: PgSsl;
};

const VERIFY_TLS = { rejectUnauthorized: true } as const;

const SSL_QUERY_KEYS = new Set([
  'ssl',
  'sslcert',
  'sslkey',
  'sslmode',
  'sslrootcert',
  'uselibpqcompat',
]);

/**
 * Hosts that run without TLS. Production hosts always verify.
 */
export function isLocalPostgresHost(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host === '::1';
}

export function postgresHostFromUrl(
  connectionString: string,
): string | undefined {
  try {
    const hostname = new URL(connectionString).hostname;
    if (hostname.length === 0) {
      return undefined;
    }
    return hostname;
  } catch {
    return undefined;
  }
}

export function pgSslForConnectionString(
  connectionString: string | undefined,
): PgSsl {
  if (connectionString === undefined || connectionString.length === 0) {
    return VERIFY_TLS;
  }
  const hostname = postgresHostFromUrl(connectionString);
  if (hostname !== undefined && isLocalPostgresHost(hostname)) {
    return false;
  }
  return VERIFY_TLS;
}

/**
 * Drops ssl query keys from a copy of the URL. `pg` parses `sslmode` from
 * `connectionString` and overwrites an explicit `ssl` option.
 */
export function connectionStringWithoutSslQuery(
  connectionString: string,
): string {
  const queryIndex = connectionString.indexOf('?');
  if (queryIndex === -1) {
    return connectionString;
  }
  const base = connectionString.slice(0, queryIndex);
  const params = new URLSearchParams(connectionString.slice(queryIndex + 1));
  let changed = false;
  for (const key of [...params.keys()]) {
    if (SSL_QUERY_KEYS.has(key.toLowerCase())) {
      params.delete(key);
      changed = true;
    }
  }
  if (!changed) {
    return connectionString;
  }
  const query = params.toString();
  return query.length === 0 ? base : `${base}?${query}`;
}

export function pgAdapterConfig(
  connectionString: string | undefined,
): PgAdapterConfig {
  return {
    connectionString:
      connectionString === undefined || connectionString.length === 0
        ? connectionString
        : connectionStringWithoutSslQuery(connectionString),
    max: PG_POOL_MAX,
    ssl: pgSslForConnectionString(connectionString),
  };
}
