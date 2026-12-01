import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaPlanetScale } from '@prisma/adapter-planetscale';

import {
  databaseTlsBootLog,
  mariaDbPoolConfig,
  readDatabaseSsl,
} from '@/lib/database-ssl';
import { PrismaClient } from '@/prisma/client';

const omitConfig = {
  user: {
    kycCountry: true,
    kycAddress: true,
    kycDOB: true,
    kycIDNumber: true,
    kycIDType: true,
    kycName: true,
  },
};

export type PrismaClientEnv = {
  readonly DATABASE_URL: string | undefined;
  readonly DATABASE_SSL: string | undefined;
  readonly DATABASE_SSL_CA: string | undefined;
};

export function createPrismaClient(env: PrismaClientEnv): PrismaClient {
  const databaseUrl = env.DATABASE_URL || '';
  const databaseSsl = readDatabaseSsl({
    DATABASE_SSL: env.DATABASE_SSL,
    DATABASE_SSL_CA: env.DATABASE_SSL_CA,
  });
  const isPlanetScale =
    databaseUrl.includes('aws.connect.psdb.cloud') ||
    databaseUrl.includes('.psdb.cloud') ||
    databaseUrl.includes('planetscale');

  if (isPlanetScale) {
    const adapter = new PrismaPlanetScale({ url: databaseUrl, fetch });

    return new PrismaClient({
      adapter,
      omit: omitConfig,
      transactionOptions: { maxWait: 5000, timeout: 15000 },
    });
  }

  const pool = mariaDbPoolConfig(databaseUrl, databaseSsl);
  if (databaseSsl.mode === 'require') {
    console.info(databaseTlsBootLog(new Date()));
  }

  const adapter = new PrismaMariaDb(pool);

  return new PrismaClient({
    adapter,
    omit: omitConfig,
    transactionOptions: { maxWait: 5000, timeout: 15000 },
  });
}

const prismaClient = createPrismaClient({
  DATABASE_URL: process.env.DATABASE_URL,
  DATABASE_SSL: process.env.DATABASE_SSL,
  DATABASE_SSL_CA: process.env.DATABASE_SSL_CA,
});

declare const globalThis: { prismaGlobal: typeof prismaClient } & typeof global;

export const prisma = globalThis.prismaGlobal ?? prismaClient;

if (process.env.NODE_ENV !== 'production') globalThis.prismaGlobal = prisma;
