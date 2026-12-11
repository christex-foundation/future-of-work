import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { configDefaults, defineConfig } from 'vitest/config';

process.env.APP_ENV ??= 'test';

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  test: {
    environment: 'node',
    include: [
      'src/**/*.test.ts',
      'tests/unit/**/*.test.ts',
      'tests/acceptance/ci/**/*.test.ts',
    ],
    reporters: ['default', 'junit', 'json'],
    outputFile: {
      junit: 'test-results/unit-junit.xml',
      json: 'test-results/unit-report.json',
    },
    // Next compiles every file under src/pages as a route.
    exclude: [...configDefaults.exclude, 'src/pages/**'],
    reporters: ['default', 'junit'],
    outputFile: {
      junit: 'test-results/unit-junit.xml',
    },
    retry: 0,
    setupFiles: ['tests/unit/setup.ts'],
    env: {
      APP_ENV: 'test',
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
