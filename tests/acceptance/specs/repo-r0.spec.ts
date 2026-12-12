// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Repository-visible R0 rows that do not need a browser.
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '../support/fixtures';
import { ac, journey } from '../support/ac';

const REPO = process.cwd();
const read = (rel: string): string =>
  fs.readFileSync(path.join(REPO, rel), 'utf8');
const exists = (rel: string): boolean => fs.existsSync(path.join(REPO, rel));
const isFile = (rel: string): boolean => {
  try {
    return fs.statSync(path.join(REPO, rel)).isFile();
  } catch {
    return false;
  }
};

const IMPORT_SPEC_RE = /(?:from|import|require)\s*\(?\s*['"]([^'"]+)['"]/g;
const deadName = (...parts: readonly string[]): string => parts.join('');
const GOOGLE_APIS = deadName('google', 'apis');
const AIR_TABLE = deadName('air', 'table');
const EARN_COGNITO = deadName('earn', 'cognito');
const SHEET_CLIENT_RE = new RegExp(
  `\\b(?:${GOOGLE_APIS}|google-spreadsheet|sheets\\.${GOOGLE_APIS}\\.com|google.?sheets|gsheets|spreadsheet|${AIR_TABLE})\\b`,
  'i',
);
const PAYMENT_RECORD_ROUTE =
  'src/pages/api/sponsor-dashboard/submission/add-payment.ts';

const localImportRel = (fromRel: string, spec: string): string | undefined => {
  let withoutExt: string | undefined;
  if (spec.startsWith('@/')) {
    withoutExt = path.join('src', spec.slice(2));
  } else if (spec.startsWith('.')) {
    withoutExt = path.normalize(path.join(path.dirname(fromRel), spec));
  } else {
    return undefined;
  }
  const candidates = [
    withoutExt,
    `${withoutExt}.ts`,
    `${withoutExt}.tsx`,
    `${withoutExt}.js`,
    path.join(withoutExt, 'index.ts'),
    path.join(withoutExt, 'index.tsx'),
  ];
  const hit = candidates.find((rel) => isFile(rel));
  if (hit === undefined || hit.startsWith('src/generated/')) {
    return undefined;
  }
  return hit;
};

const collectLocalModules = (entryRel: string): readonly string[] => {
  const seen = new Set<string>();
  const queue = [entryRel];
  while (queue.length > 0) {
    const rel = queue.pop();
    if (rel === undefined || seen.has(rel)) continue;
    seen.add(rel);
    const source = read(rel);
    IMPORT_SPEC_RE.lastIndex = 0;
    let match = IMPORT_SPEC_RE.exec(source);
    while (match) {
      const spec = match[1];
      if (spec !== undefined) {
        const next = localImportRel(rel, spec);
        if (next !== undefined && !seen.has(next)) {
          queue.push(next);
        }
      }
      match = IMPORT_SPEC_RE.exec(source);
    }
  }
  return [...seen];
};

test.describe('repository R0 checks', { tag: ['@public'] }, () => {
  test(`${ac('H1')} mise.toml pins node and pnpm and .nvmrc is gone`, () => {
    const mise = read('mise.toml');
    expect(mise).toMatch(/node\s*=\s*"24"/);
    expect(mise).toMatch(/pnpm\s*=\s*"10\./);
    expect(exists('.nvmrc')).toBe(false);
  });

  test(`${ac('H2')} packageManager is pnpm and setup uses a frozen lockfile`, () => {
    const pkg = JSON.parse(read('package.json')) as {
      packageManager?: string;
    };
    expect(pkg.packageManager ?? '').toMatch(/^pnpm@/);
    expect(read('mise.toml')).toContain('pnpm install --frozen-lockfile');
    expect(read('.github/workflows/ci.yml')).toContain(
      'pnpm install --frozen-lockfile',
    );
  });

  test(`${ac('H3')} a Biome config is committed, pnpm lint runs biome, and oxlint is gone`, () => {
    expect(exists('biome.json') || exists('biome.jsonc')).toBe(true);
    const pkg = JSON.parse(read('package.json')) as {
      scripts?: Record<string, string>;
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    expect(pkg.scripts?.lint ?? '').toContain('biome check');
    const depNames = [
      ...Object.keys(pkg.dependencies ?? {}),
      ...Object.keys(pkg.devDependencies ?? {}),
    ];
    expect(depNames.some((name) => /oxlint|oxfmt/i.test(name))).toBe(false);
    expect(read('.husky/pre-commit')).toContain('lint-staged');
    expect(read('lint-staged.config.js')).toContain('biome check');
  });

  test(`${ac('H4')} ci.yml has one aggregate job named ci`, () => {
    expect(read('.github/workflows/ci.yml')).toMatch(/^\s+name: ci$/m);
  });

  test('ci.yml names handbook gates and the bundle budget script', () => {
    const ci = read('.github/workflows/ci.yml');
    for (const needle of [
      'pnpm lint',
      'biome format',
      'pnpm check-types',
      'pnpm test',
      'check-licenses.mjs',
      'check-bundle-budget.mjs',
    ]) {
      expect(ci, needle).toContain(needle);
    }
  });

  test(`${ac('A1')} AGENTS.md is at the repo root, 200 lines or fewer, and holds setup and test`, () => {
    const text = read('AGENTS.md');
    const lines = text.split(/\r?\n/);
    expect(lines.length).toBeLessThanOrEqual(200);
    expect(text).toMatch(/mise run setup/);
    expect(text).toMatch(/pnpm (lint|test)/);
  });

  test('tsconfig enables strict and noUncheckedIndexedAccess', () => {
    const tsconfig = read('tsconfig.json');
    expect(tsconfig).toMatch(/"strict"\s*:\s*true/);
    expect(tsconfig).toMatch(/"noUncheckedIndexedAccess"\s*:\s*true/);
  });

  test(`${ac('A11')} CODEOWNERS routes security-sensitive paths to the CTO`, () => {
    const owners = read('.github/CODEOWNERS');
    expect(owners).toMatch(/src\/sldtp\/auth\//);
    expect(owners).toMatch(/prisma\//);
    expect(owners).toMatch(
      /src\/(sldtp\/platform|features\/emails|pages\/api\/sponsor-dashboard\/submission\/add-payment)/,
    );
  });

  test('package.json has Serwist and idb-keyval and no next-pwa', () => {
    const pkg = JSON.parse(read('package.json')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const names = {
      ...pkg.dependencies,
      ...pkg.devDependencies,
    };
    expect(names['next-pwa']).toBeUndefined();
    expect(names['@serwist/next'] ?? names.serwist).toBeDefined();
    expect(names['idb-keyval']).toBeDefined();
    expect(read('next.config.ts')).not.toMatch(/next-pwa/);
  });

  test('.env.example holds names and placeholders only', () => {
    const example = read('.env.example');
    expect(example).not.toMatch(/\bsk_live_/);
    expect(example).not.toMatch(
      /postgresql:\/\/[^:]+:[^@]+@(?!127\.0\.0\.1|localhost)/,
    );
    expect(example).toMatch(/RESEND_API_KEY=/);
    expect(example).toMatch(/PRIVY_APP_SECRET=/);
  });

  test(`${ac('I136-2')} no workflow triggers on an integration branch`, () => {
    const ci = read('.github/workflows/ci.yml');
    expect(ci).not.toMatch(/^\s+-\s+integration\s*$/m);
    expect(ci).toMatch(/^\s+-\s+develop\s*$/m);
  });

  test(`${ac('I259-3')} Dependabot version updates target develop`, () => {
    const dependabot = read('.github/dependabot.yml');
    const targets = [...dependabot.matchAll(/target-branch:\s*"([^"]+)"/g)].map(
      (match) => match[1],
    );
    expect(targets.length).toBeGreaterThan(0);
    expect(targets.every((branch) => branch === 'develop')).toBe(true);
  });

  test(`${ac('I236-8')} FEATURE_LEARN is in budgets.json`, () => {
    const budgets = read('budgets.json');
    expect(budgets).toMatch(/\/learn/);
  });

  test(`${ac('I263-4')} docs/spec.md no longer treats integration as the live branch`, () => {
    const spec = read('docs/spec.md');
    expect(spec).not.toMatch(/branch integration/);
    expect(spec).not.toMatch(/FoW still uses integration/);
  });

  test(`${ac('#109/J6')} the spam-dispute route writes in-app and makes no outbound call`, () => {
    const source = read('src/app/api/spam-dispute/route.ts');
    expect(source).toContain("kind: 'SPAM_DISPUTE'");
    expect(source).toContain('addCreditDispute');
    expect(source).not.toMatch(
      new RegExp(
        `\\b(?:fetch|${AIR_TABLE}|${EARN_COGNITO}|${GOOGLE_APIS}|spreadsheet)\\b`,
        'i',
      ),
    );
  });

  test(`${journey(0)} the payment-record route and its imports reference no Google Sheets or sheet client`, () => {
    const modules = collectLocalModules(PAYMENT_RECORD_ROUTE);
    expect(modules).toContain(PAYMENT_RECORD_ROUTE);
    expect(modules.length).toBeGreaterThan(1);
    for (const rel of modules) {
      expect(read(rel), rel).not.toMatch(SHEET_CLIENT_RE);
    }
  });

  test(`${journey(4)} the AI writer shows a fail-closed error when the key is unset`, () => {
    const chat = read(
      'src/features/listing-builder/components/AutoGenerate/Chat.tsx',
    );
    expect(chat).toContain(
      'Failed to generate description, please try again later',
    );
    const spec = read('docs/spec.md');
    expect(spec).toMatch(/AI buttons show an error\. Core flows unaffected/);
  });
});
