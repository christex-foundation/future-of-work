import { readFileSync } from 'node:fs';
import { isIP } from 'node:net';
import { checkServerIdentity, type PeerCertificate } from 'node:tls';

export const DATABASE_TLS_ON_MESSAGE = 'database tls on';

export type DatabaseSslEnv = {
  readonly DATABASE_SSL: string | undefined;
  readonly DATABASE_SSL_CA: string | undefined;
};

export type DatabaseSsl =
  | { readonly mode: 'off' }
  | { readonly mode: 'require'; readonly ca: string | undefined };

type ServerIdentityCheck = (
  hostname: string,
  cert: PeerCertificate,
) => Error | undefined;

export type MariaDbSsl = {
  readonly rejectUnauthorized: true;
  readonly ca?: string;
  readonly servername?: string;
  readonly checkServerIdentity?: ServerIdentityCheck;
};

export type MariaDbPoolConfig = {
  readonly host: string;
  readonly port: number;
  readonly user: string;
  readonly password: string | undefined;
  readonly database: string;
  readonly connectionLimit: number;
  readonly ssl?: MariaDbSsl;
};

const MODE_OFF = 'off';
const MODE_REQUIRE = 'require';

export function readDatabaseSsl(env: DatabaseSslEnv): DatabaseSsl {
  const mode = env.DATABASE_SSL?.trim() ?? '';
  if (mode === '' || mode === MODE_OFF) {
    return { mode: 'off' };
  }
  if (mode !== MODE_REQUIRE) {
    throw new Error(
      `DATABASE_SSL must be "off" or "require". Received "${mode.slice(0, 40)}".`,
    );
  }
  return { mode: 'require', ca: readCa(env.DATABASE_SSL_CA) };
}

export function mariaDbPoolConfig(
  databaseUrl: string,
  ssl: DatabaseSsl,
): MariaDbPoolConfig {
  const url = new URL(databaseUrl);
  const pool: MariaDbPoolConfig = {
    host: url.hostname,
    port: parseInt(url.port, 10) || 3306,
    user: url.username || 'root',
    password: url.password ? decodeURIComponent(url.password) : undefined,
    database: url.pathname.slice(1),
    connectionLimit: 5,
  };
  if (ssl.mode === 'off') {
    return pool;
  }
  return { ...pool, ssl: sslOptions(url.hostname, ssl.ca) };
}

export function databaseTlsBootLog(now: Date): string {
  return JSON.stringify({
    time: now.toISOString(),
    level: 'info',
    msg: DATABASE_TLS_ON_MESSAGE,
  });
}

function readCa(value: string | undefined): string | undefined {
  const trimmed = value?.trim() ?? '';
  if (trimmed === '') {
    return undefined;
  }
  const pem = trimmed.replace(/\\n/g, '\n');
  if (pem.includes('-----BEGIN')) {
    return pem;
  }
  try {
    return readFileSync(trimmed, 'utf8');
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'unknown error';
    throw new Error(`DATABASE_SSL_CA could not be read: ${detail}`);
  }
}

function sslOptions(host: string, ca: string | undefined): MariaDbSsl {
  const ssl: {
    rejectUnauthorized: true;
    ca?: string;
    servername?: string;
    checkServerIdentity?: ServerIdentityCheck;
  } = { rejectUnauthorized: true };
  if (ca !== undefined) {
    ssl.ca = ca;
  }
  if (isIP(host) === 0) {
    ssl.servername = host;
    return ssl;
  }
  ssl.checkServerIdentity = (_hostname, cert) =>
    checkServerIdentity(host, cert);
  return ssl;
}
