import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  databaseTlsBootLog,
  mariaDbPoolConfig,
  readDatabaseSsl,
} from './database-ssl';

const url = 'mysql://root:p%40ss@localhost:3306/earn_db';

const plaintextPool = {
  host: 'localhost',
  port: 3306,
  user: 'root',
  password: 'p@ss',
  database: 'earn_db',
  connectionLimit: 5,
};

describe('readDatabaseSsl', () => {
  it('stays off when DATABASE_SSL is unset', () => {
    expect(
      readDatabaseSsl({
        DATABASE_SSL: undefined,
        DATABASE_SSL_CA: undefined,
      }),
    ).toEqual({ mode: 'off' });
  });

  it('stays off for an empty DATABASE_SSL', () => {
    expect(
      readDatabaseSsl({
        DATABASE_SSL: '  ',
        DATABASE_SSL_CA: '/no/such/ca.pem',
      }),
    ).toEqual({ mode: 'off' });
  });

  it('stays off when DATABASE_SSL is off and ignores a CA', () => {
    expect(
      readDatabaseSsl({
        DATABASE_SSL: 'off',
        DATABASE_SSL_CA: '/no/such/ca.pem',
      }),
    ).toEqual({ mode: 'off' });
  });

  it('throws when DATABASE_SSL is not off or require', () => {
    expect(() =>
      readDatabaseSsl({
        DATABASE_SSL: 'prefer',
        DATABASE_SSL_CA: undefined,
      }),
    ).toThrow(/DATABASE_SSL/);
  });

  it('requires TLS and keeps the CA unset when no CA is given', () => {
    expect(
      readDatabaseSsl({
        DATABASE_SSL: 'require',
        DATABASE_SSL_CA: '  ',
      }),
    ).toEqual({ mode: 'require', ca: undefined });
  });

  it('reads a PEM from DATABASE_SSL_CA and turns escaped newlines into real ones', () => {
    const pem =
      '-----BEGIN CERTIFICATE-----\\nMIIB\\n-----END CERTIFICATE-----';

    expect(
      readDatabaseSsl({
        DATABASE_SSL: ' require ',
        DATABASE_SSL_CA: pem,
      }),
    ).toEqual({
      mode: 'require',
      ca: '-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----',
    });
  });

  it('reads a CA file path', () => {
    const dir = mkdtempSync(join(tmpdir(), 'db-ssl-'));
    const path = join(dir, 'ca.pem');
    writeFileSync(
      path,
      '-----BEGIN CERTIFICATE-----\nFILE\n-----END CERTIFICATE-----\n',
    );

    expect(
      readDatabaseSsl({
        DATABASE_SSL: 'require',
        DATABASE_SSL_CA: path,
      }),
    ).toEqual({
      mode: 'require',
      ca: '-----BEGIN CERTIFICATE-----\nFILE\n-----END CERTIFICATE-----\n',
    });
  });

  it('throws when the CA path cannot be read', () => {
    expect(() =>
      readDatabaseSsl({
        DATABASE_SSL: 'require',
        DATABASE_SSL_CA: '/no/such/ca.pem',
      }),
    ).toThrow(/DATABASE_SSL_CA/);
  });
});

describe('databaseTlsBootLog', () => {
  it('names TLS in the boot line and does not include a host', () => {
    const line = databaseTlsBootLog(new Date('2026-12-01T00:00:00.000Z'));
    const parsed = JSON.parse(line) as {
      readonly time: string;
      readonly level: string;
      readonly msg: string;
    };

    expect(parsed).toEqual({
      time: '2026-12-01T00:00:00.000Z',
      level: 'info',
      msg: 'database tls on',
    });
    expect(line).not.toMatch(/localhost|password|BEGIN/);
  });
});

describe('mariaDbPoolConfig', () => {
  it('matches the plaintext pool and omits ssl when TLS is off', () => {
    const config = mariaDbPoolConfig(url, { mode: 'off' });

    expect(config).toEqual(plaintextPool);
    expect(Object.hasOwn(config, 'ssl')).toBe(false);
  });

  it('verifies the server name and omits ca when TLS is required without a CA', () => {
    const config = mariaDbPoolConfig(url, {
      mode: 'require',
      ca: undefined,
    });

    expect(config).toMatchObject(plaintextPool);
    expect(config.ssl).toEqual({
      rejectUnauthorized: true,
      servername: 'localhost',
    });
  });

  it('passes the CA when TLS is required with a certificate', () => {
    const config = mariaDbPoolConfig(url, {
      mode: 'require',
      ca: '-----BEGIN CERTIFICATE-----\nCA\n-----END CERTIFICATE-----\n',
    });

    expect(config.ssl).toMatchObject({
      rejectUnauthorized: true,
      servername: 'localhost',
      ca: '-----BEGIN CERTIFICATE-----\nCA\n-----END CERTIFICATE-----\n',
    });
  });

  it('checks an IP address without setting the TLS server name to that IP', () => {
    const config = mariaDbPoolConfig('mysql://ci:ci@127.0.0.1:3306/ci', {
      mode: 'require',
      ca: undefined,
    });

    expect(config.ssl?.servername).toBeUndefined();
    expect(config.ssl?.rejectUnauthorized).toBe(true);
    expect(typeof config.ssl?.checkServerIdentity).toBe('function');
  });
});
