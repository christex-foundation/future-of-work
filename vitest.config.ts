import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { configDefaults, defineConfig } from 'vitest/config';

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tests/unit/**/*.test.ts'],
    // Next compiles every file under src/pages as a route.
    exclude: [...configDefaults.exclude, 'src/pages/**'],
    retry: 0,
    setupFiles: ['tests/unit/setup.ts'],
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
