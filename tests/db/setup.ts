import { beforeEach } from 'vitest';

import { resetDb } from './helpers';

function allowDbSeedAgainstTestDatabase(): void {
  const dbUrl = process.env.DATABASE_URL;
  if (dbUrl === undefined || dbUrl.length === 0) {
    return;
  }
  delete process.env.PRODUCTION_DATABASE_URL;
  process.env.STAGING_NEON_ENDPOINT = new URL(dbUrl).hostname;
}

allowDbSeedAgainstTestDatabase();

beforeEach(async () => {
  allowDbSeedAgainstTestDatabase();
  await resetDb();
});
