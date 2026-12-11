import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

process.env.APP_ENV ??= 'test';
process.env.NEXT_PUBLIC_SITE_URL ??= 'http://127.0.0.1:3000';
process.env.NEXT_PUBLIC_PRIVY_APP_ID ??= 'build-placeholder-0000000';
process.env.PRIVY_APP_SECRET ??= 'build-placeholder';
process.env.PRIVY_VERIFICATION_KEY ??= 'build-placeholder';

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/db/**/*.test.ts'],
    reporters: ['default', 'junit', 'json'],
    outputFile: {
      junit: 'test-results/db-junit.xml',
      json: 'test-results/db-report.json',
    },
    setupFiles: ['./tests/db/setup.ts'],
    fileParallelism: false,
    maxWorkers: 1,
    sequence: { concurrent: false },
    retry: 0,
    hookTimeout: 30_000,
    testTimeout: 30_000,
    env: {
      APP_ENV: 'test',
      NEXT_PUBLIC_SITE_URL: 'http://127.0.0.1:3000',
      NEXT_PUBLIC_PRIVY_APP_ID: 'build-placeholder-0000000',
      PRIVY_APP_SECRET: 'build-placeholder',
      PRIVY_VERIFICATION_KEY: 'build-placeholder',
    },
  },
  resolve: {
    alias: [
      {
        find: /^@\/public\/(.*)/,
        replacement: `${root}/public/$1`,
      },
      {
        find: /^@\/prisma\/(.*)/,
        replacement: `${root}/src/generated/prisma/$1`,
      },
      {
        find: /^@\/(.*)/,
        replacement: `${root}/src/$1`,
      },
    ],
  },
});
