import { execFileSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import {
  mariaDbPoolConfig,
  readDatabaseSsl,
  type MariaDbPoolConfig,
} from '@/lib/database-ssl';
import type { PrismaClient } from '@/prisma/client';

const container = 'fow-db-tls-proof';
const hostName = 'db-tls.invalid';
const hostsMarker = 'fow-db-tls-proof';
const port = 33066;
const rootPassword = 'CiTlsProof1';
const appUser = 'ci';
const appPassword = 'CiTlsProof1';
const database = 'ci';

type CreatePrismaClient = (env: {
  readonly DATABASE_URL: string | undefined;
  readonly DATABASE_SSL: string | undefined;
  readonly DATABASE_SSL_CA: string | undefined;
}) => PrismaClient;

let createPrismaClient: CreatePrismaClient;
let caPem = '';
let wrongCaPem = '';
let docker: readonly string[] = ['docker'];

function commandPrefix(): readonly string[] {
  try {
    execFileSync('docker', ['info'], { stdio: 'ignore' });
    return ['docker'];
  } catch {
    return ['sudo', 'docker'];
  }
}

function run(args: readonly string[]): string {
  const [bin, ...prefix] = docker;
  if (bin === undefined) {
    throw new Error('Missing docker executable.');
  }
  try {
    return execFileSync(bin, [...prefix, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (error) {
    const stderr =
      error instanceof Error && 'stderr' in error ? String(error.stderr) : '';
    const message = error instanceof Error ? error.message : 'command failed';
    throw new Error(`${message}\n${stderr}`);
  }
}

function openssl(args: readonly string[]): void {
  execFileSync('openssl', [...args], { stdio: 'ignore' });
}

function writeCerts(dir: string): void {
  openssl([
    'req',
    '-new',
    '-x509',
    '-nodes',
    '-days',
    '2',
    '-newkey',
    'rsa:2048',
    '-keyout',
    join(dir, 'ca-key.pem'),
    '-out',
    join(dir, 'ca.pem'),
    '-subj',
    '/CN=Test CA',
  ]);
  openssl([
    'req',
    '-new',
    '-nodes',
    '-newkey',
    'rsa:2048',
    '-keyout',
    join(dir, 'server-key.pem'),
    '-out',
    join(dir, 'server.csr'),
    '-subj',
    `/CN=${hostName}`,
  ]);
  const san = join(dir, 'san.cnf');
  writeFileSync(
    san,
    `subjectAltName=DNS:${hostName},IP:127.0.0.1\nextendedKeyUsage=serverAuth\n`,
  );
  openssl([
    'x509',
    '-req',
    '-in',
    join(dir, 'server.csr'),
    '-CA',
    join(dir, 'ca.pem'),
    '-CAkey',
    join(dir, 'ca-key.pem'),
    '-CAcreateserial',
    '-out',
    join(dir, 'server-cert.pem'),
    '-days',
    '2',
    '-extfile',
    san,
  ]);
  openssl([
    'req',
    '-new',
    '-x509',
    '-nodes',
    '-days',
    '2',
    '-newkey',
    'rsa:2048',
    '-keyout',
    join(dir, 'wrong-ca-key.pem'),
    '-out',
    join(dir, 'wrong-ca.pem'),
    '-subj',
    '/CN=Wrong CA',
  ]);
  chmodSync(dir, 0o755);
  chmodSync(join(dir, 'server-key.pem'), 0o600);
  chmodSync(join(dir, 'ca.pem'), 0o644);
  chmodSync(join(dir, 'server-cert.pem'), 0o644);
  execFileSync('sudo', [
    'chown',
    '999:999',
    join(dir, 'server-key.pem'),
    join(dir, 'ca.pem'),
    join(dir, 'server-cert.pem'),
  ]);
}

function waitUntilReady(): void {
  const deadline = Date.now() + 90_000;
  let lastError = 'mysql did not accept the root password';
  while (Date.now() < deadline) {
    try {
      run([
        'exec',
        container,
        'mysql',
        '--protocol=socket',
        '-uroot',
        `-p${rootPassword}`,
        '-e',
        'SELECT 1',
      ]);
      return;
    } catch (error) {
      lastError = error instanceof Error ? error.message : lastError;
      execFileSync('sleep', ['1']);
    }
  }
  let logs = '';
  try {
    logs = run(['logs', '--tail', '40', container]);
  } catch {
    logs = 'docker logs failed';
  }
  throw new Error(`${lastError}\n${logs}`);
}

function startMysql(certDir: string): void {
  run(['rm', '-f', container]);
  run([
    'run',
    '-d',
    '--name',
    container,
    '-e',
    `MYSQL_ROOT_PASSWORD=${rootPassword}`,
    '-p',
    `${port}:3306`,
    '-v',
    `${certDir}:/certs:ro`,
    'mysql:8.4',
    '--require-secure-transport=ON',
    '--ssl-ca=/certs/ca.pem',
    '--ssl-cert=/certs/server-cert.pem',
    '--ssl-key=/certs/server-key.pem',
  ]);
  waitUntilReady();
  run([
    'exec',
    container,
    'mysql',
    '--protocol=socket',
    '-uroot',
    `-p${rootPassword}`,
    '-e',
    `CREATE DATABASE ${database}; CREATE USER '${appUser}'@'%' IDENTIFIED WITH caching_sha2_password BY '${appPassword}'; GRANT ALL PRIVILEGES ON ${database}.* TO '${appUser}'@'%';`,
  ]);
  const cipher = run([
    'exec',
    container,
    'mysql',
    '--protocol=TCP',
    '-h127.0.0.1',
    '-uroot',
    `-p${rootPassword}`,
    '--ssl-mode=REQUIRED',
    '--ssl-ca=/certs/ca.pem',
    '-N',
    '-e',
    "SHOW STATUS LIKE 'Ssl_cipher'",
  ]).trim();
  if (!cipher.includes('TLS_')) {
    throw new Error(`MySQL did not negotiate TLS. Status: ${cipher}`);
  }
}

function appUrl(host: string): string {
  return `mysql://${appUser}:${appPassword}@${host}:${port}/${database}`;
}

function clientEnv(
  host: string,
  ssl: string | undefined,
  ca: string | undefined,
): {
  readonly DATABASE_URL: string;
  readonly DATABASE_SSL: string | undefined;
  readonly DATABASE_SSL_CA: string | undefined;
} {
  return {
    DATABASE_URL: appUrl(host),
    DATABASE_SSL: ssl,
    DATABASE_SSL_CA: ca,
  };
}

async function selectOne(client: PrismaClient): Promise<number> {
  const rows =
    await client.$queryRawUnsafe<Array<Record<string, unknown>>>(
      'SELECT 1 AS ok',
    );
  const ok = rows[0]?.ok;
  if (ok === undefined) {
    throw new Error(`SELECT 1 returned ${JSON.stringify(rows)}`);
  }
  return Number(ok);
}

async function sessionCipher(client: PrismaClient): Promise<string> {
  const rows = await client.$queryRawUnsafe<Array<Record<string, unknown>>>(
    "SHOW STATUS LIKE 'Ssl_cipher'",
  );
  const row = rows[0];
  if (row === undefined) {
    throw new Error('SHOW STATUS returned no row');
  }
  for (const [key, value] of Object.entries(row)) {
    if (key.toLowerCase() === 'value') {
      return String(value);
    }
  }
  throw new Error(`SHOW STATUS row had no Value: ${JSON.stringify(row)}`);
}

function addHost(): void {
  const current = readFileSync('/etc/hosts', 'utf8');
  if (current.includes(hostsMarker)) {
    return;
  }
  execFileSync('sudo', ['tee', '-a', '/etc/hosts'], {
    input: `127.0.0.1 ${hostName} # ${hostsMarker}\n`,
    stdio: ['pipe', 'ignore', 'pipe'],
  });
}

function removeHost(): void {
  const current = readFileSync('/etc/hosts', 'utf8');
  if (!current.includes(hostsMarker)) {
    return;
  }
  const next = current
    .split('\n')
    .filter((line) => !line.includes(hostsMarker))
    .join('\n');
  execFileSync('sudo', ['tee', '/etc/hosts'], {
    input: next.endsWith('\n') ? next : `${next}\n`,
    stdio: ['pipe', 'ignore', 'pipe'],
  });
}

function errorText(error: unknown): string {
  const parts: string[] = [];
  let current: unknown = error;
  const seen = new Set<unknown>();
  while (current !== undefined && current !== null && !seen.has(current)) {
    seen.add(current);
    if (current instanceof Error) {
      parts.push(current.message);
      current = current.cause;
      continue;
    }
    parts.push(String(current));
    break;
  }
  return parts.join('\n');
}

function firstLine(text: string): string {
  const line = text.split('\n').find((part) => part.trim() !== '');
  return line ?? text;
}

function bootLines(lines: readonly string[]): readonly string[] {
  return lines.filter((line) => line.includes('database tls on'));
}

async function expectQueryFailure(client: PrismaClient): Promise<void> {
  try {
    const ok = await selectOne(client);
    throw new Error(`query succeeded with ${ok}`);
  } catch (error) {
    const text = errorText(error);
    process.stdout.write(`${firstLine(text)}\n`);
    expect(text).toMatch(
      /45028|certificate|self-signed|RSA public key|secure transport/i,
    );
  }
}

async function expectDriverRejects(
  config: MariaDbPoolConfig,
  pattern: RegExp,
): Promise<void> {
  const mariadb = createRequire(
    new URL(
      '../../node_modules/@prisma/adapter-mariadb/package.json',
      import.meta.url,
    ),
  )('mariadb') as {
    createConnection: (
      options: MariaDbPoolConfig & { readonly connectTimeout: number },
    ) => Promise<{ end: () => Promise<void> }>;
  };
  try {
    const connection = await mariadb.createConnection({
      ...config,
      connectTimeout: 8000,
    });
    await connection.end();
    throw new Error('driver connected');
  } catch (error) {
    const text = error instanceof Error ? error.message : String(error);
    process.stdout.write(`${firstLine(text)}\n`);
    expect(text).toMatch(pattern);
  }
}

describe.skipIf(process.env.DB_TLS_PROOF !== '1')('MySQL 8.4 TLS', () => {
  beforeAll(async () => {
    docker = commandPrefix();
    addHost();
    const certDir = mkdtempSync(join(tmpdir(), 'fow-db-tls-'));
    writeCerts(certDir);
    caPem = readFileSync(join(certDir, 'ca.pem'), 'utf8');
    wrongCaPem = readFileSync(join(certDir, 'wrong-ca.pem'), 'utf8');
    startMysql(certDir);
    process.env.DATABASE_URL = appUrl(hostName);
    delete process.env.DATABASE_SSL;
    delete process.env.DATABASE_SSL_CA;
    const loaded = await import('@/prisma');
    createPrismaClient = loaded.createPrismaClient;
  }, 180_000);

  afterAll(() => {
    try {
      run(['rm', '-f', container]);
    } catch {
      // docker is absent
    }
    removeHost();
  });

  it('runs SELECT 1 over TLS with caching_sha2_password', async () => {
    const plugin = run([
      'exec',
      container,
      'mysql',
      '--protocol=socket',
      '-uroot',
      `-p${rootPassword}`,
      '-N',
      '-e',
      `SELECT plugin FROM mysql.user WHERE user='${appUser}' AND host='%'`,
    ]).trim();
    const lines: string[] = [];
    const spy = vi
      .spyOn(console, 'info')
      .mockImplementation((line?: unknown) => {
        lines.push(String(line));
      });
    let client: PrismaClient | undefined;
    let ipClient: PrismaClient | undefined;
    try {
      client = createPrismaClient(clientEnv(hostName, 'require', caPem));
      ipClient = createPrismaClient(clientEnv('127.0.0.1', 'require', caPem));
      const ok = await selectOne(client);
      const cipher = await sessionCipher(client);
      const ipOk = await selectOne(ipClient);
      const ipCipher = await sessionCipher(ipClient);
      const logged = bootLines(lines);
      process.stdout.write(`plugin=${plugin}\n`);
      process.stdout.write(`select=${ok} cipher=${cipher}\n`);
      process.stdout.write(`ip select=${ipOk} cipher=${ipCipher}\n`);
      process.stdout.write(`${logged[0]}\n`);
      expect(plugin).toBe('caching_sha2_password');
      expect(ok).toBe(1);
      expect(cipher.startsWith('TLS_')).toBe(true);
      expect(ipOk).toBe(1);
      expect(ipCipher.startsWith('TLS_')).toBe(true);
      expect(logged.length).toBeGreaterThan(0);
      expect(JSON.parse(logged[0] ?? '{}')).toMatchObject({
        level: 'info',
        msg: 'database tls on',
      });
    } finally {
      spy.mockRestore();
      await client?.$disconnect();
      await ipClient?.$disconnect();
    }
  }, 60_000);

  it('rejects a wrong CA', async () => {
    const config = mariaDbPoolConfig(
      appUrl(hostName),
      readDatabaseSsl({ DATABASE_SSL: 'require', DATABASE_SSL_CA: wrongCaPem }),
    );
    await expectDriverRejects(config, /self-signed|certificate/i);
    let client: PrismaClient | undefined;
    try {
      client = createPrismaClient(clientEnv(hostName, 'require', wrongCaPem));
      await expectQueryFailure(client);
    } finally {
      await client?.$disconnect();
    }
  }, 60_000);

  it('rejects a missing CA', async () => {
    const config = mariaDbPoolConfig(
      appUrl(hostName),
      readDatabaseSsl({ DATABASE_SSL: 'require', DATABASE_SSL_CA: undefined }),
    );
    await expectDriverRejects(config, /self-signed|certificate/i);
    let client: PrismaClient | undefined;
    try {
      client = createPrismaClient(clientEnv(hostName, 'require', undefined));
      await expectQueryFailure(client);
    } finally {
      await client?.$disconnect();
    }
  }, 60_000);

  it('keeps the plaintext path when DATABASE_SSL is unset', async () => {
    const lines: string[] = [];
    const spy = vi
      .spyOn(console, 'info')
      .mockImplementation((line?: unknown) => {
        lines.push(String(line));
      });
    let client: PrismaClient | undefined;
    try {
      client = createPrismaClient(clientEnv(hostName, undefined, undefined));
      await expectDriverRejects(
        mariaDbPoolConfig(
          appUrl(hostName),
          readDatabaseSsl({
            DATABASE_SSL: undefined,
            DATABASE_SSL_CA: undefined,
          }),
        ),
        /RSA public key|secure transport/i,
      );
      await expectQueryFailure(client);
      expect(bootLines(lines)).toEqual([]);
    } finally {
      spy.mockRestore();
      await client?.$disconnect();
    }
  }, 60_000);
});
