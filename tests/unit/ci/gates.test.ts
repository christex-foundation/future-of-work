// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..',
);
const script = path.join(repoRoot, 'scripts/ci/gates.mjs');

interface CliResult {
  readonly status: number;
  readonly stdout: string;
  readonly stderr: string;
}

type EnvOverlay = Readonly<Record<string, string | undefined>>;

const runCli = (
  args: readonly string[],
  env: EnvOverlay = {},
  input: string | undefined = undefined,
): CliResult => {
  const merged: NodeJS.ProcessEnv = { ...process.env, ...env };
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) delete merged[key];
  }
  const result = spawnSync(process.execPath, [script, ...args], {
    encoding: 'utf8',
    env: merged,
    input,
  });
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
};

const writeJson = (fileName: string, value: unknown): string => {
  const dir = mkdtempSync(path.join(tmpdir(), 'gates-'));
  const filePath = path.join(dir, fileName);
  writeFileSync(filePath, `${JSON.stringify(value)}\n`);
  return filePath;
};

describe('docs-only', () => {
  it('is true when every path is markdown', () => {
    const result = runCli(['docs-only'], {
      CHANGED_FILES: 'README.md\ndocs/architecture/deployment.md\n',
    });

    expect(result.status).toBe(0);
    expect(result.stdout).toBe('docs_only=true\n');
  });

  it('is false when a non-markdown path changes', () => {
    const result = runCli(['docs-only'], {
      CHANGED_FILES: 'README.md\nsrc/lib/env.ts\n',
    });

    expect(result.status).toBe(0);
    expect(result.stdout).toBe('docs_only=false\n');
  });

  it('is false when a workflow file changes next to markdown', () => {
    const result = runCli(['docs-only'], {
      CHANGED_FILES:
        'docs/architecture/deployment.md\n.github/workflows/ci.yml\n',
    });

    expect(result.status).toBe(0);
    expect(result.stdout).toBe('docs_only=false\n');
  });

  it('is false when the file list is empty', () => {
    const result = runCli(['docs-only'], { CHANGED_FILES: '' });

    expect(result.status).toBe(0);
    expect(result.stdout).toBe('docs_only=false\n');
  });

  it('reads NUL-separated stdin', () => {
    const result = runCli(
      ['docs-only'],
      { CHANGED_FILES: undefined },
      'a.md\0b.md\0',
    );

    expect(result.status).toBe(0);
    expect(result.stdout).toBe('docs_only=true\n');
  });
});

describe('pr-title', () => {
  it('[AC:H8] accepts Conventional Commits titles used in this repo', () => {
    for (const title of [
      'ci: add aggregate ci job and PR hygiene gates',
      'chore(ci): pin Actions',
      'ops: register seed-staging workflow on main',
      'feat(api)!: break the old envelope',
    ]) {
      const result = runCli(['pr-title'], { PR_TITLE: title });
      expect({ title, status: result.status, stderr: result.stderr }).toEqual({
        title,
        status: 0,
        stderr: '',
      });
    }
  });

  it('[AC:H8] rejects titles that are not Conventional Commits', () => {
    for (const title of [
      'Fix login',
      'feat:',
      'feat:no-space',
      'Feat: wrong type case',
      '',
    ]) {
      const result = runCli(['pr-title'], { PR_TITLE: title });
      expect(result.status).toBe(1);
      expect(result.stderr).toBe('pr-title\n');
    }
  });
});

describe('head-branch', () => {
  it('allows develop, hotfix/*, and ops/* into main', () => {
    for (const head of ['develop', 'hotfix/payment', 'ops/register-workflow']) {
      const result = runCli(['head-branch'], {
        BASE_REF: 'main',
        HEAD_REF: head,
      });
      expect({ head, status: result.status }).toEqual({ head, status: 0 });
    }
  });

  it('rejects other heads into main', () => {
    for (const head of [
      'cursor/foo',
      'hotfix',
      'hotfix/',
      'ops',
      'feature/x',
    ]) {
      const result = runCli(['head-branch'], {
        BASE_REF: 'main',
        HEAD_REF: head,
      });
      expect(result.status).toBe(1);
      expect(result.stderr).toBe('head-branch\n');
    }
  });

  it('does not constrain PRs into develop', () => {
    const result = runCli(['head-branch'], {
      BASE_REF: 'develop',
      HEAD_REF: 'cursor/ci-aggregate-pr-hygiene-b158',
    });

    expect(result.status).toBe(0);
  });
});

describe('deps-approved', () => {
  const base = writeJson('base.json', {
    dependencies: { next: '16.4.6' },
    devDependencies: { vitest: '4.0.0' },
  });

  it('passes when no direct dependency is added', () => {
    const head = writeJson('head.json', {
      dependencies: { next: '16.4.7' },
      devDependencies: { vitest: '4.1.0' },
    });
    const result = runCli(['deps-approved', base, head], { PR_LABELS: '' });

    expect(result.status).toBe(0);
  });

  it('fails when a new direct dependency has no deps-approved label', () => {
    const head = writeJson('head.json', {
      dependencies: { next: '16.4.6', zod: '3.25.0' },
      devDependencies: { vitest: '4.0.0' },
    });
    const result = runCli(['deps-approved', base, head], { PR_LABELS: '' });

    expect(result.status).toBe(1);
    expect(result.stderr).toBe('deps-approved missing for zod\n');
  });

  it('passes when a new direct dependency has the label', () => {
    const head = writeJson('head.json', {
      dependencies: { next: '16.4.6' },
      devDependencies: { vitest: '4.0.0', biome: '1.0.0' },
    });
    const result = runCli(['deps-approved', base, head], {
      PR_LABELS: 'ready,deps-approved',
    });

    expect(result.status).toBe(0);
  });
});

describe('aggregate', () => {
  const greenPr = (): EnvOverlay => ({
    CHANGES_RESULT: 'success',
    DOCS_ONLY: 'false',
    EVENT_NAME: 'pull_request',
    REF: 'refs/pull/9/merge',
    CHECK_RESULT: 'success',
    AUDIT_RESULT: 'success',
    IMAGE_RESULT: 'success',
    GITLEAKS_RESULT: 'success',
    SEMGREP_RESULT: 'success',
    RULESET_RESULT: 'success',
    HYGIENE_RESULT: 'success',
    POLICY_RESULT: 'success',
    CSP_RESULT: 'success',
    BUNDLE_RESULT: 'success',
    ACCEPTANCE_REGRESSION_RESULT: 'success',
    DIFF_COVERAGE_RESULT: 'success',
  });

  it('passes when every required gate succeeded', () => {
    const result = runCli(['aggregate'], greenPr());

    expect(result.status).toBe(0);
    expect(result.stdout).toBe('ok\n');
  });

  it('fails when a code change skips check', () => {
    const result = runCli(['aggregate'], {
      ...greenPr(),
      CHECK_RESULT: 'skipped',
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toBe('check is skipped, required success\n');
  });

  it('passes a docs-only PR that skipped the heavy gates', () => {
    const result = runCli(['aggregate'], {
      ...greenPr(),
      DOCS_ONLY: 'true',
      CHECK_RESULT: 'skipped',
      AUDIT_RESULT: 'skipped',
      IMAGE_RESULT: 'skipped',
      GITLEAKS_RESULT: 'skipped',
      SEMGREP_RESULT: 'skipped',
      CSP_RESULT: 'skipped',
      BUNDLE_RESULT: 'skipped',
      ACCEPTANCE_REGRESSION_RESULT: 'skipped',
      DIFF_COVERAGE_RESULT: 'skipped',
    });

    expect(result.status).toBe(0);
  });

  it('fails a docs-only run if a skipped-optional gate failed', () => {
    const result = runCli(['aggregate'], {
      ...greenPr(),
      DOCS_ONLY: 'true',
      CHECK_RESULT: 'failure',
      AUDIT_RESULT: 'skipped',
      IMAGE_RESULT: 'skipped',
      GITLEAKS_RESULT: 'skipped',
      SEMGREP_RESULT: 'skipped',
      CSP_RESULT: 'skipped',
      BUNDLE_RESULT: 'skipped',
      ACCEPTANCE_REGRESSION_RESULT: 'skipped',
      DIFF_COVERAGE_RESULT: 'skipped',
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toBe('check is failure\n');
  });

  it('allows image to skip on a push to main', () => {
    const result = runCli(['aggregate'], {
      ...greenPr(),
      EVENT_NAME: 'push',
      REF: 'refs/heads/main',
      IMAGE_RESULT: 'skipped',
      HYGIENE_RESULT: 'skipped',
    });

    expect(result.status).toBe(0);
  });

  it('requires image on a push to develop', () => {
    const result = runCli(['aggregate'], {
      ...greenPr(),
      EVENT_NAME: 'push',
      REF: 'refs/heads/develop',
      IMAGE_RESULT: 'skipped',
      HYGIENE_RESULT: 'skipped',
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toBe('image is skipped, required success\n');
  });

  it('fails when a pull request skips hygiene', () => {
    const result = runCli(['aggregate'], {
      ...greenPr(),
      HYGIENE_RESULT: 'skipped',
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toBe('hygiene is skipped, required success\n');
  });

  it('fails when the shared ruleset is skipped', () => {
    const result = runCli(['aggregate'], {
      ...greenPr(),
      RULESET_RESULT: 'skipped',
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toBe('ruleset is skipped, required success\n');
  });

  it('still requires the shared ruleset on a docs-only PR', () => {
    const result = runCli(['aggregate'], {
      ...greenPr(),
      DOCS_ONLY: 'true',
      CHECK_RESULT: 'skipped',
      AUDIT_RESULT: 'skipped',
      IMAGE_RESULT: 'skipped',
      GITLEAKS_RESULT: 'skipped',
      SEMGREP_RESULT: 'skipped',
      CSP_RESULT: 'skipped',
      BUNDLE_RESULT: 'skipped',
      ACCEPTANCE_REGRESSION_RESULT: 'skipped',
      DIFF_COVERAGE_RESULT: 'skipped',
      RULESET_RESULT: 'skipped',
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toBe('ruleset is skipped, required success\n');
  });

  it('passes a weekly schedule that skipped FoW jobs and kept the ruleset green', () => {
    const result = runCli(['aggregate'], {
      ...greenPr(),
      EVENT_NAME: 'schedule',
      REF: 'refs/heads/develop',
      CHECK_RESULT: 'skipped',
      AUDIT_RESULT: 'skipped',
      IMAGE_RESULT: 'skipped',
      GITLEAKS_RESULT: 'skipped',
      SEMGREP_RESULT: 'skipped',
      CSP_RESULT: 'skipped',
      BUNDLE_RESULT: 'skipped',
      HYGIENE_RESULT: 'skipped',
      ACCEPTANCE_REGRESSION_RESULT: 'skipped',
      DIFF_COVERAGE_RESULT: 'skipped',
    });

    expect(result.status).toBe(0);
    expect(result.stdout).toBe('ok\n');
  });

  it('still requires the shared ruleset on a weekly schedule', () => {
    const result = runCli(['aggregate'], {
      ...greenPr(),
      EVENT_NAME: 'schedule',
      REF: 'refs/heads/develop',
      CHECK_RESULT: 'skipped',
      AUDIT_RESULT: 'skipped',
      IMAGE_RESULT: 'skipped',
      GITLEAKS_RESULT: 'skipped',
      SEMGREP_RESULT: 'skipped',
      CSP_RESULT: 'skipped',
      BUNDLE_RESULT: 'skipped',
      HYGIENE_RESULT: 'skipped',
      ACCEPTANCE_REGRESSION_RESULT: 'skipped',
      DIFF_COVERAGE_RESULT: 'skipped',
      RULESET_RESULT: 'skipped',
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toBe('ruleset is skipped, required success\n');
  });

  it('fails when policy is skipped', () => {
    const result = runCli(['aggregate'], {
      ...greenPr(),
      POLICY_RESULT: 'skipped',
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toBe('policy is skipped, required success\n');
  });

  it('fails when a code change skips bundle', () => {
    const result = runCli(['aggregate'], {
      ...greenPr(),
      BUNDLE_RESULT: 'skipped',
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toBe('bundle is skipped, required success\n');
  });

  it('fails when a code change skips csp', () => {
    const result = runCli(['aggregate'], {
      ...greenPr(),
      CSP_RESULT: 'skipped',
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toBe('csp is skipped, required success\n');
  });

  it('fails closed when changes did not succeed', () => {
    const result = runCli(['aggregate'], {
      ...greenPr(),
      CHANGES_RESULT: 'failure',
      CHECK_RESULT: 'skipped',
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toBe('changes is failure\n');
  });

  it('treats an empty file list as a code change, not docs-only', () => {
    const docs = runCli(['docs-only'], { CHANGED_FILES: '' });
    const result = runCli(['aggregate'], {
      ...greenPr(),
      DOCS_ONLY: docs.stdout.includes('docs_only=true') ? 'true' : 'false',
      CHECK_RESULT: 'skipped',
    });

    expect(docs.stdout).toBe('docs_only=false\n');
    expect(result.status).toBe(1);
  });

  it('fails when a needed job is cancelled', () => {
    const result = runCli(['aggregate'], {
      ...greenPr(),
      CHECK_RESULT: 'cancelled',
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toBe('check is cancelled, required success\n');
  });

  it('[AC:I300-4] fails the aggregate when acceptance-regression fails', () => {
    const result = runCli(['aggregate'], {
      ...greenPr(),
      ACCEPTANCE_REGRESSION_RESULT: 'failure',
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toBe(
      'acceptance-regression is failure, required success\n',
    );
  });

  it('[AC:I300-4] fails the aggregate when diff-coverage fails', () => {
    const result = runCli(['aggregate'], {
      ...greenPr(),
      DIFF_COVERAGE_RESULT: 'failure',
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toBe('diff-coverage is failure, required success\n');
  });

  it('[AC:I300-4] passes a docs-only PR that skipped both new gates', () => {
    const result = runCli(['aggregate'], {
      ...greenPr(),
      DOCS_ONLY: 'true',
      CHECK_RESULT: 'skipped',
      AUDIT_RESULT: 'skipped',
      IMAGE_RESULT: 'skipped',
      GITLEAKS_RESULT: 'skipped',
      SEMGREP_RESULT: 'skipped',
      CSP_RESULT: 'skipped',
      BUNDLE_RESULT: 'skipped',
      ACCEPTANCE_REGRESSION_RESULT: 'skipped',
      DIFF_COVERAGE_RESULT: 'skipped',
    });

    expect(result.status).toBe(0);
  });
});

describe('ci.yml aggregate', () => {
  const workflowsDir = path.join(repoRoot, '.github/workflows');
  const ciYml = readFileSync(path.join(workflowsDir, 'ci.yml'), 'utf8');
  const jobsSection = ciYml.split('\njobs:\n')[1] ?? '';
  const jobs = [...jobsSection.matchAll(/^ {2}([a-z0-9_-]+):$/gm)].flatMap(
    (match) => (match[1] === undefined ? [] : [match[1]]),
  );

  it('is the only workflow job named ci', () => {
    const namedCi: string[] = [];
    for (const file of readdirSync(workflowsDir)) {
      if (!file.endsWith('.yml') && !file.endsWith('.yaml')) continue;
      const text = readFileSync(path.join(workflowsDir, file), 'utf8');
      if (/\n {2}ci:\n/.test(text) || /\n {4}name: ci\n/.test(text)) {
        namedCi.push(file);
      }
    }
    expect(namedCi).toEqual(['ci.yml']);
    expect(ciYml).toMatch(/\n {2}ci:\n {4}name: ci\n/);
    expect(jobs.filter((job) => job === 'ci')).toEqual(['ci']);
  });

  it('runs on always() and fails if a needed job failed or was cancelled', () => {
    expect(ciYml).toMatch(/\n {4}if: always\(\)\n/);
    expect(ciYml).not.toContain('!cancelled()');
    expect(ciYml).toContain("contains(needs.*.result, 'failure')");
    expect(ciYml).toContain("contains(needs.*.result, 'cancelled')");
  });

  it('needs every other job in the workflow', () => {
    const ciBlock = jobsSection.slice(jobsSection.indexOf('\n  ci:\n'));
    const other = jobs.filter((job) => job !== 'ci');
    expect(other.length).toBeGreaterThan(0);
    for (const job of other) {
      expect(ciBlock).toContain(`- ${job}`);
    }
  });

  it('[AC:I300-4] needs acceptance-regression and diff-coverage', () => {
    const ciBlock = jobsSection.slice(jobsSection.indexOf('\n  ci:\n'));
    expect(jobs).toContain('acceptance-regression');
    expect(jobs).toContain('diff-coverage');
    expect(ciBlock).toContain('- acceptance-regression');
    expect(ciBlock).toContain('- diff-coverage');
    expect(ciYml).toContain("needs.changes.outputs.docs_only != 'true'");
  });
});
