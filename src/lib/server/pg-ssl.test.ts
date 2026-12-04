import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

import {
  connectionStringWithoutSslQuery,
  isLocalPostgresHost,
  pgAdapterConfig,
  pgSslForConnectionString,
  postgresHostFromUrl,
} from './pg-ssl';

const VERIFY = { rejectUnauthorized: true } as const;

const require = createRequire(import.meta.url);

type PgConnectionParameters = {
  readonly ssl: unknown;
};

const ConnectionParameters = require('pg/lib/connection-parameters') as new (
  config: unknown,
) => PgConnectionParameters;

describe('isLocalPostgresHost', () => {
  it('treats loopback names as local', () => {
    expect(isLocalPostgresHost('localhost')).toBe(true);
    expect(isLocalPostgresHost('LOCALHOST')).toBe(true);
    expect(isLocalPostgresHost('127.0.0.1')).toBe(true);
    expect(isLocalPostgresHost('::1')).toBe(true);
    expect(isLocalPostgresHost('[::1]')).toBe(true);
  });

  it('treats every other host as remote', () => {
    expect(isLocalPostgresHost('db.example.com')).toBe(false);
    expect(isLocalPostgresHost('postgres')).toBe(false);
  });
});

describe('pgSslForConnectionString', () => {
  it('disables TLS only for localhost URLs', () => {
    expect(
      pgSslForConnectionString('postgresql://user:pass@127.0.0.1:5432/earn_db'),
    ).toBe(false);
    expect(
      pgSslForConnectionString(
        'postgresql://user:pass@localhost:5432/earn_db?sslmode=require',
      ),
    ).toBe(false);
    expect(
      pgSslForConnectionString('postgresql://user:pass@[::1]:5432/earn_db'),
    ).toBe(false);
  });

  it('verifies TLS for remote hosts even when sslmode says otherwise', () => {
    expect(
      pgSslForConnectionString(
        'postgresql://user:pass@db.example.com/neondb?sslmode=disable',
      ),
    ).toEqual(VERIFY);
    expect(
      pgSslForConnectionString(
        'postgresql://user:pass@db.example.com:5432/app',
      ),
    ).toEqual(VERIFY);
  });

  it('fails closed when the URL is missing or unparseable', () => {
    expect(pgSslForConnectionString(undefined)).toEqual(VERIFY);
    expect(pgSslForConnectionString('')).toEqual(VERIFY);
    expect(pgSslForConnectionString('not a url')).toEqual(VERIFY);
  });
});

describe('connectionStringWithoutSslQuery', () => {
  it('drops sslmode and keeps other query keys', () => {
    expect(
      connectionStringWithoutSslQuery(
        'postgresql://user:pass@db.example.com/neondb?sslmode=require&connect_timeout=10',
      ),
    ).toBe('postgresql://user:pass@db.example.com/neondb?connect_timeout=10');
  });
});

describe('pgAdapterConfig', () => {
  it('sets ssl from the host and strips sslmode from the copy pg sees', () => {
    const url = 'postgresql://user:pass@127.0.0.1:5432/earn_db?sslmode=require';
    expect(pgAdapterConfig(url)).toEqual({
      connectionString: 'postgresql://user:pass@127.0.0.1:5432/earn_db',
      max: 5,
      ssl: false,
    });
    expect(postgresHostFromUrl(url)).toBe('127.0.0.1');
  });

  it('makes pg keep explicit ssl when the original URL has sslmode', () => {
    const remote = new ConnectionParameters(
      pgAdapterConfig(
        'postgresql://user:pass@db.example.com/neondb?sslmode=disable',
      ),
    );
    expect(remote.ssl).toEqual(VERIFY);

    const local = new ConnectionParameters(
      pgAdapterConfig(
        'postgresql://user:pass@127.0.0.1:5432/earn_db?sslmode=require',
      ),
    );
    expect(local.ssl).toBe(false);
  });
});
