// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { ac } from '../support/ac';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..',
);

const SLDTP_MODULES = [
  'admin',
  'auth',
  'hubs',
  'learning',
  'platform',
  'skills',
] as const;

const PR_TEMPLATE_HEADINGS = [
  'Why',
  'What changed',
  'Scope',
  'Tradeoffs',
  'Blast radius',
  'Verification',
  'Skills',
] as const;

const ARCHITECTURE_DOCS = [
  'README.md',
  'system-context.md',
  'components.md',
  'data-flow.md',
  'deployment.md',
  'module-map.md',
  'route-inventory.json',
] as const;

interface CliResult {
  readonly status: number;
  readonly stdout: string;
  readonly stderr: string;
}

function readRepo(rel: string): string {
  return readFileSync(path.join(repoRoot, rel), 'utf8');
}

function runNode(scriptRel: string, args: readonly string[] = []): CliResult {
  const result = spawnSync(
    process.execPath,
    [path.join(repoRoot, scriptRel), ...args],
    { encoding: 'utf8', cwd: repoRoot },
  );
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
}

function walkTs(dir: string): string[] {
  const out: string[] = [];
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkTs(abs));
    } else if (entry.name.endsWith('.ts')) {
      out.push(abs);
    }
  }
  return out;
}

function sldtpModuleOf(file: string): string | undefined {
  const rel = path.relative(path.join(repoRoot, 'src/sldtp'), file);
  if (rel.startsWith('..')) return undefined;
  return rel.split(path.sep)[0];
}

function importedSldtpModule(
  fromFile: string,
  specifier: string,
): string | undefined {
  if (specifier.startsWith('@/sldtp/')) {
    return specifier.slice('@/sldtp/'.length).split('/')[0];
  }
  if (specifier.includes('src/sldtp/')) {
    const rest = specifier.slice(
      specifier.indexOf('src/sldtp/') + 'src/sldtp/'.length,
    );
    return rest.split('/')[0];
  }
  if (specifier.startsWith('.')) {
    const resolved = path.resolve(path.dirname(fromFile), specifier);
    return sldtpModuleOf(resolved);
  }
  return undefined;
}

function assertAuditAtHigh(): void {
  const ci = readRepo('.github/workflows/ci.yml');
  expect(ci).toContain('pnpm audit --audit-level=high');
}

function assertPnpmOverrides(): void {
  const pkg = JSON.parse(readRepo('package.json')) as {
    readonly pnpm: { readonly overrides: Readonly<Record<string, string>> };
  };
  expect(pkg.pnpm.overrides['unstorage>h3']).toBe('1.15.11');
  expect(pkg.pnpm.overrides.dompurify).toBe('3.5.1');
  expect(pkg.pnpm.overrides['socket.io-parser']).toBe('4.2.7');
  expect(pkg.pnpm.overrides['rollup-plugin-terser>rollup']).toBe('2.80.0');
  expect(pkg.pnpm.overrides['workbox-build>rollup']).toBe('2.80.0');
}

function assertDependabotTargetsDevelop(): void {
  const dependabot = readRepo('.github/dependabot.yml');
  const targets = [...dependabot.matchAll(/target-branch:\s*"([^"]+)"/g)].map(
    (match) => match[1],
  );
  expect(targets.length).toBeGreaterThan(0);
  expect(targets.every((branch) => branch === 'develop')).toBe(true);
}

function assertMigrateDiffInCi(): void {
  const ci = readRepo('.github/workflows/ci.yml');
  expect(ci).toContain('pnpm exec prisma migrate deploy');
  expect(ci).toContain('pnpm exec prisma migrate diff');
  expect(ci).toContain('--exit-code');
}

function assertLaunchUnsetsSecrets(): void {
  const launch = readRepo(
    '.cursor/skills/verify-future-of-work/scripts/launch.sh',
  );
  expect(launch).toContain(
    'unset UPSTASH_REDIS_REST_URL UPSTASH_REDIS_REST_TOKEN REDIS_URL AGENT_REDIS_URL',
  );
  expect(launch).toContain(
    'unset CLOUDINARY_API_KEY CLOUDINARY_CLOUD_NAME CLOUDINARY_API_SECRET FEEPAYER_PRIVATE_KEY',
  );
}

function assertLaunchRefusesForeignSha(): void {
  const launch = readRepo(
    '.cursor/skills/verify-future-of-work/scripts/launch.sh',
  );
  expect(launch).toMatch(
    /recorded server is for a different git SHA than HEAD/,
  );
}

function importGoesThroughIndex(
  fromFile: string,
  specifier: string,
  targetModule: string,
): boolean {
  if (specifier.startsWith('@/sldtp/')) {
    const rest = specifier.slice(`@/sldtp/${targetModule}`.length);
    return rest === '' || rest === '/index' || rest === '/index.ts';
  }
  if (specifier.startsWith('.')) {
    const resolved = path.resolve(path.dirname(fromFile), specifier);
    const rel = path.relative(
      path.join(repoRoot, 'src/sldtp', targetModule),
      resolved,
    );
    return rel === '' || rel === 'index' || rel === 'index.ts';
  }
  return false;
}

describe('R0 gate wrappers', () => {
  it(`${ac('H3')} a Biome config exists, lint runs biome, and oxlint is gone`, () => {
    expect(
      existsSync(path.join(repoRoot, 'biome.json')) ||
        existsSync(path.join(repoRoot, 'biome.jsonc')),
    ).toBe(true);
    const pkg = JSON.parse(readRepo('package.json')) as {
      readonly scripts: Readonly<Record<string, string>>;
      readonly dependencies: Readonly<Record<string, string>>;
      readonly devDependencies: Readonly<Record<string, string>>;
    };
    expect(pkg.scripts.lint).toContain('biome check');
    const depNames = [
      ...Object.keys(pkg.dependencies),
      ...Object.keys(pkg.devDependencies),
    ];
    expect(depNames.some((name) => /oxlint|oxfmt/i.test(name))).toBe(false);
    expect(readRepo('.husky/pre-commit')).toContain('lint-staged');
    expect(readRepo('lint-staged.config.js')).toContain('biome check');
  });

  it(`${ac('H8')} pull request template has the seven handbook sections`, () => {
    const body = readRepo('.github/PULL_REQUEST_TEMPLATE.md');
    for (const heading of PR_TEMPLATE_HEADINGS) {
      expect(body).toContain(`## ${heading}`);
    }
  });

  it(`${ac('G1')} staging is the develop deployment on the stable host`, () => {
    const vercel = JSON.parse(readRepo('vercel.json')) as {
      readonly environments?: unknown;
    };
    expect(vercel.environments).toBeUndefined();
    expect(readRepo('tests/acceptance/support/env.ts')).toContain(
      "DEFAULT_BASE_URL = 'https://cf-future-of-work.vercel.app'",
    );
    expect(readRepo('docs/spec.md')).toMatch(
      /Production deploys from the vX\.Y\.Z tag/,
    );
  });

  it(`${ac('G1')} acceptance.yml is PR report-only; tick.yml runs the signed-in suite on staging`, () => {
    const workflow = readRepo('.github/workflows/acceptance.yml');
    expect(workflow).toContain(
      'E2E_BASE_URL: https://cf-future-of-work.vercel.app',
    );
    expect(workflow).toContain(
      'DATABASE_URL_UNPOOLED: postgresql://placeholder@localhost:5432/placeholder',
    );
    expect(workflow).toContain('pnpm exec playwright test');
    expect(workflow).not.toMatch(/--grep @public/);
    expect(workflow).not.toMatch(/STAGING_DATABASE_URL/);
    expect(workflow).not.toMatch(/PRODUCTION_DATABASE/);
    expect(workflow).not.toMatch(/FEEPAYER_PRIVATE_KEY/);
    expect(workflow).not.toContain('acceptance-signed-in');
    expect(workflow).not.toMatch(/\$\{\{\s*secrets\./);
    expect(workflow).toMatch(
      /^on:\n {2}pull_request:\n {2}workflow_dispatch:/m,
    );

    const tick = readRepo('.github/workflows/tick.yml');
    expect(tick).toMatch(/STAGING_URL: \$\{{\s*vars\.STAGING_URL\s*}}/);
    expect(tick).not.toContain('cf-future-of-work.vercel.app');
    for (const name of [
      'PRIVY_TEST_TALENT_EMAIL',
      'PRIVY_TEST_BUSINESS_EMAIL',
      'PRIVY_TEST_ADMIN_EMAIL',
      'PRIVY_TEST_TALENT_OTP',
      'PRIVY_TEST_BUSINESS_OTP',
      'PRIVY_TEST_ADMIN_OTP',
      'PRIVY_TEST_OTP',
      'MAIL_CAPTURE_SECRET',
    ]) {
      expect(tick, name).toContain(`secrets.${name}`);
    }
    expect(tick).toMatch(
      /^ {10}MAIL_CAPTURE_SECRET: \$\{{\s*secrets\.MAIL_CAPTURE_SECRET\s*}}$/m,
    );
    expect(tick).not.toMatch(/^ {6}MAIL_CAPTURE_SECRET:/m);
  });

  it(`${ac('H13')} CI runs the SPDX header check`, () => {
    const ci = readRepo('.github/workflows/ci.yml');
    expect(ci).toContain('node scripts/ci/check-spdx.mjs');
  });

  it(`${ac('H15')} CI runs knip`, () => {
    const ci = readRepo('.github/workflows/ci.yml');
    expect(ci).toMatch(/^\s+run: pnpm knip\s*$/m);
  });

  it(`${ac('A2')} Cursor rules exist and point at AGENTS.md`, () => {
    const rulesDir = path.join(repoRoot, '.cursor/rules');
    const files = readdirSync(rulesDir).filter((name) => name.endsWith('.mdc'));
    expect(files.length).toBeGreaterThan(0);
    expect(files).toContain('cursor-rules.mdc');
    const cursorRules = readRepo('.cursor/rules/cursor-rules.mdc');
    expect(cursorRules).toMatch(/AGENTS\.md/);
  });

  it(`${ac('A3')} every first-level src/sldtp folder has a README with purpose, public API and imports`, () => {
    const result = runNode('scripts/ci/check-sldtp-readmes.mjs', [
      '--root',
      repoRoot,
    ]);
    expect({ status: result.status, stderr: result.stderr }).toEqual({
      status: 0,
      stderr: '',
    });
    for (const name of SLDTP_MODULES) {
      const body = readRepo(`src/sldtp/${name}/README.md`);
      expect(body, name).toMatch(/Purpose:/);
      expect(body, name).toMatch(/Public API:/);
      expect(body, name).toMatch(/Allowed imports:/);
    }
  });

  it(`${ac('A4')} the six SLDTP module folders exist`, () => {
    for (const name of SLDTP_MODULES) {
      expect(
        existsSync(path.join(repoRoot, 'src/sldtp', name, 'index.ts')),
      ).toBe(true);
    }
  });

  it(`${ac('A5')} SLDTP modules import each other only through index.ts`, () => {
    const files = walkTs(path.join(repoRoot, 'src/sldtp'));
    const violations: string[] = [];
    const importRe = /from\s+['"]([^'"]+)['"]/g;
    for (const file of files) {
      const fromModule = sldtpModuleOf(file);
      if (fromModule === undefined) continue;
      const source = readFileSync(file, 'utf8');
      if (/from ['"](?:@\/pages\/|src\/pages\/)/.test(source)) {
        violations.push(`${file}: imports src/pages`);
      }
      for (const match of source.matchAll(importRe)) {
        const specifier = match[1];
        if (specifier === undefined) continue;
        const target = importedSldtpModule(file, specifier);
        if (target === undefined || target === fromModule) continue;
        if (!importGoesThroughIndex(file, specifier, target)) {
          violations.push(`${file}: ${specifier}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it(`${ac('A8')} route inventory matches the handlers on this repo`, () => {
    const result = runNode('scripts/check-route-inventory.mjs');
    expect(result.status, result.stdout + result.stderr).toBe(0);
    expect(result.stdout).toMatch(/input: validated/);
  });

  it(`${ac('A12')} architecture docs are present`, () => {
    for (const name of ARCHITECTURE_DOCS) {
      expect(existsSync(path.join(repoRoot, 'docs/architecture', name))).toBe(
        true,
      );
    }
    const index = readRepo('docs/architecture/README.md');
    expect(index).toMatch(/system-context\.md/);
    expect(index).toMatch(/module-map\.md/);
  });

  it('CI runs Semgrep and the shared engineering-standards ruleset', () => {
    const ci = readRepo('.github/workflows/ci.yml');
    expect(ci).toContain('--config p/javascript');
    expect(ci).toContain('semgrep --test semgrep-rules');
    expect(ci).toContain('--config semgrep-rules');
    expect(ci).toContain(
      'christex-foundation/engineering-standards/.github/workflows/reusable-ruleset.yml@',
    );
  });

  it(`${ac('I259-2')} CI runs pnpm audit at high`, () => {
    assertAuditAtHigh();
  });

  it(`${ac('I259-5')} CI runs pnpm audit at high`, () => {
    assertAuditAtHigh();
  });

  it(`${ac('I259-1')} package.json overrides pin h3, dompurify, socket.io-parser and rollup`, () => {
    assertPnpmOverrides();
  });

  it(`${ac('I259-5')} package.json overrides pin h3, dompurify, socket.io-parser and rollup`, () => {
    assertPnpmOverrides();
  });

  it(`${ac('I259-3')} Dependabot version updates target develop`, () => {
    assertDependabotTargetsDevelop();
  });

  it(`${ac('I259-5')} Dependabot version updates target develop`, () => {
    assertDependabotTargetsDevelop();
  });

  it(`${ac('I263-3')} docs describe the release/x.y cut`, () => {
    const spec = readRepo('docs/spec.md');
    expect(spec).toMatch(/release\/x\.y/);
  });

  it(`${ac('I112-1')} the baseline migration defines 22 tables`, () => {
    const baselineRel = 'prisma/migrations/0000_baseline/migration.sql';
    expect(existsSync(path.join(repoRoot, baselineRel))).toBe(true);
    const baseline = readRepo(baselineRel);
    const tables = [...baseline.matchAll(/^CREATE TABLE\s+/gm)];
    expect(tables).toHaveLength(22);
  });

  it(`${ac('I111-3')} CI applies the baseline and runs migrate diff --exit-code`, () => {
    assertMigrateDiffInCi();
  });

  it(`${ac('I145-3')} CI applies the baseline and runs migrate diff --exit-code`, () => {
    assertMigrateDiffInCi();
  });

  it(`${ac('I262-1')} launch.sh unsets Redis, Cloudinary, and the fee-payer`, () => {
    assertLaunchUnsetsSecrets();
  });

  it(`${ac('I262-5')} launch.sh unsets Redis, Cloudinary, and the fee-payer`, () => {
    assertLaunchUnsetsSecrets();
  });

  it(`${ac('I262-2')} launch.sh refuses a recorded server from another SHA`, () => {
    assertLaunchRefusesForeignSha();
  });

  it(`${ac('I262-5')} launch.sh refuses a recorded server from another SHA`, () => {
    assertLaunchRefusesForeignSha();
  });
});
