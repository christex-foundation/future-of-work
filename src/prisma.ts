import { PrismaPg } from '@prisma/adapter-pg';

import { PrismaClient } from '@/prisma/client';

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
  max: 5,
});

const prismaClient = new PrismaClient({
  adapter,
  transactionOptions: { maxWait: 5000, timeout: 15000 },
});

declare const globalThis: { prismaGlobal: typeof prismaClient } & typeof global;

export const prisma = globalThis.prismaGlobal ?? prismaClient;

if (process.env.NODE_ENV !== 'production') globalThis.prismaGlobal = prisma;
