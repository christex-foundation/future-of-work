// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);
const script = path.join(repoRoot, 'scripts/check-route-inventory.mjs');

interface CheckerResult {
  readonly status: number;
  readonly stdout: string;
}

const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

const runChecker = (
  root: string,
  extra: readonly string[] = [],
): CheckerResult => {
  const result = spawnSync(
    process.execPath,
    [
      script,
      '--root',
      root,
      '--inventory',
      path.join(root, 'docs/architecture/route-inventory.json'),
      ...extra,
    ],
    { encoding: 'utf8' },
  );
  return { status: result.status ?? 1, stdout: result.stdout ?? '' };
};

const writeFiles = (files: Readonly<Record<string, string>>): string => {
  const root = mkdtempSync(path.join(tmpdir(), 'route-inventory-'));
  roots.push(root);
  for (const [rel, body] of Object.entries(files)) {
    const abs = path.join(root, rel);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(abs, body);
  }
  return root;
};

const inventoryPath = (root: string): string =>
  path.join(root, 'docs/architecture/route-inventory.json');

const publicGet = `export default async function handler(req, res) {
  return res.status(200).json({ ok: true });
}
`;

const withAuthPost = `export default withAuth(async function handler(req, res) {
  return res.status(200).json(req.body);
});
`;

const withSponsor = `export default withSponsorAuth(async function handler(req, res) {
  return res.status(200).json({ ok: true });
});
`;

const optionalToken = `import { getPrivyToken } from '@/features/auth/utils/getPrivyToken';
export default async function handler(req, res) {
  const privyDid = await getPrivyToken(req);
  if (privyDid) {
    return res.status(200).json({ me: true });
  }
  return res.status(200).json({ me: false });
}
`;

const baseFiles = {
  'src/pages/index.tsx': `export default function Home() { return null; }\n`,
  'src/pages/api/public.ts': publicGet,
  'src/pages/api/auth.ts': withAuthPost,
  'src/pages/api/sponsor.ts': withSponsor,
  'src/pages/api/live.ts': optionalToken,
  'src/app/healthz/route.ts': `export async function GET() { return Response.json({ ok: true }); }\n`,
};

describe('check-route-inventory', () => {
  it('classifies wrappers, optional tokens, and pages from source', () => {
    const root = writeFiles(baseFiles);
    const written = runChecker(root, ['--write']);
    expect(written.status).toBe(0);
    expect(written.stdout).toContain('OK');
    expect(written.stdout).toContain(
      'auth: public 4, authenticated 1, role-gated 1',
    );
    expect(written.stdout).toContain(
      'input: validated 0, no-input 5, legacy 1',
    );

    const check = runChecker(root);
    expect(check.status).toBe(0);
    expect(check.stdout).toContain('OK');
  });

  it('fails a new legacy route even if --write is passed', () => {
    const root = writeFiles(baseFiles);
    expect(runChecker(root, ['--write']).status).toBe(0);

    writeFileSync(path.join(root, 'src/pages/api/new-legacy.ts'), withAuthPost);
    const check = runChecker(root);
    expect(check.status).toBe(1);
    expect(check.stdout).toContain('new legacy route: /api/new-legacy');

    const write = runChecker(root, ['--write']);
    expect(write.status).toBe(1);
    expect(write.stdout).toContain('new legacy route: /api/new-legacy');
  });

  it('fails a fail-open sponsor dashboard page even if --write is passed', () => {
    const root = writeFiles({
      ...baseFiles,
      'src/pages/earn/dashboard/faq.tsx': `import { SponsorLayout } from '@/layouts/Sponsor';
export default function FAQ() { return <SponsorLayout>faq</SponsorLayout>; }
`,
    });
    expect(runChecker(root, ['--write']).status).toBe(0);

    const check = runChecker(root);
    expect(check.status).toBe(1);
    expect(check.stdout).toContain(
      'fail-open sponsor dashboard: /earn/dashboard/faq',
    );

    const write = runChecker(root, ['--write']);
    expect(write.status).toBe(1);
    expect(write.stdout).toContain(
      'fail-open sponsor dashboard: /earn/dashboard/faq',
    );
  });

  it('classifies export const GET as GET, not a star method', () => {
    const root = writeFiles({
      ...baseFiles,
      'src/app/api/const-get/route.ts':
        "import { prisma } from '@/prisma';\nexport const GET = withPersonalCache(async () => {\n  await prisma.user.findMany();\n  return Response.json({});\n});\n",
    });
    const written = runChecker(root, ['--write']);
    expect(written.status).toBe(0);

    const doc = JSON.parse(readFileSync(inventoryPath(root), 'utf8')) as {
      readonly routes: readonly {
        readonly path: string;
        readonly methods: readonly string[];
        readonly input: string;
      }[];
    };
    const route = doc.routes.find((item) => item.path === '/api/const-get');
    expect(route?.methods).toEqual(['GET']);
    expect(route?.input).not.toBe('legacy');
  });

  it('fails when the legacy count exceeds the committed budget', () => {
    const root = writeFiles(baseFiles);
    expect(runChecker(root, ['--write']).status).toBe(0);

    const doc = JSON.parse(readFileSync(inventoryPath(root), 'utf8')) as {
      version: number;
      legacyBudget: number;
      routes: unknown[];
    };
    doc.legacyBudget = 0;
    writeFileSync(inventoryPath(root), `${JSON.stringify(doc, null, 2)}\n`);

    const check = runChecker(root);
    expect(check.status).toBe(1);
    expect(check.stdout).toContain('legacy count 1 exceeds budget 0');
  });
});
