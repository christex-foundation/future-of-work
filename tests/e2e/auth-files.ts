import path from 'node:path';

export const talentAuthFile = path.join(
  process.cwd(),
  'tests/e2e/.auth/talent.json',
);

export const employerAuthFile = path.join(
  process.cwd(),
  'tests/e2e/.auth/employer.json',
);

export const employer2AuthFile = path.join(
  process.cwd(),
  'tests/e2e/.auth/employer-2.json',
);

export const adminAuthFile = path.join(
  process.cwd(),
  'tests/e2e/.auth/admin.json',
);
