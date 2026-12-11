// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import type {
  DriftIssue,
  IssueStore,
  OrgSnapshot,
} from '../../scripts/org-security-check';
import {
  APP_SECRETS_UNSET,
  DEFAULT_APPROVED_PATH,
  DRIFT_ISSUE_TITLE,
  DRIFT_MARKER,
  FOW_BOARD_LABEL,
  applyDriftPlan,
  checkAccessList,
  checkOrgTwoFactor,
  formatSummary,
  loadApprovedAccess,
  loadSnapshotFromFixtures,
  parseApprovedAccess,
  planDriftIssue,
  requireAppCredentials,
  runOrgSecurityCheck,
} from '../../scripts/org-security-check';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);
const script = path.join(repoRoot, 'scripts/org-security-check.ts');
const workflow = path.join(
  repoRoot,
  '.github/workflows/org-security-check.yml',
);
const fixtures = path.join(repoRoot, 'tests/unit/fixtures/org-security');
const checklist = path.join(repoRoot, 'docs/security/s11-checklist.md');

const runCli = (
  args: readonly string[],
  env: Readonly<Record<string, string | undefined>> = {},
): {
  readonly status: number;
  readonly stdout: string;
  readonly stderr: string;
} => {
  const merged: NodeJS.ProcessEnv = { ...process.env, ...env };
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) delete merged[key];
  }
  const result = spawnSync(
    process.execPath,
    ['--experimental-strip-types', '--no-warnings', script, ...args],
    { encoding: 'utf8', cwd: repoRoot, env: merged },
  );
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
};

const memoryStore = (): IssueStore & {
  readonly issues: DriftIssue[];
  readonly created: number[];
} => {
  const issues: DriftIssue[] = [];
  const created: number[] = [];
  let next = 1;
  return {
    issues,
    created,
    listDriftIssues: async () =>
      issues.filter((issue) => issue.state === 'open'),
    createIssue: async (input) => {
      const number = next;
      next += 1;
      created.push(number);
      issues.push({
        number,
        state: 'open',
        labels: [...input.labels],
        body: input.body,
        isPullRequest: false,
      });
      return { number };
    },
    updateIssue: async (number, body) => {
      const index = issues.findIndex((issue) => issue.number === number);
      const current = issues[index];
      if (index < 0 || current === undefined) {
        throw new Error(`missing issue ${number}`);
      }
      issues[index] = { ...current, body };
    },
  };
};

const approved = parseApprovedAccess({
  roles: ['owner'],
  handles: [],
});

describe('[AC:#279/I279-1] organisation two-factor requirement', () => {
  it('passes when the fixture has two-factor on and prints the value', () => {
    const snapshot = loadSnapshotFromFixtures(path.join(fixtures, 'pass'));
    const check = checkOrgTwoFactor(snapshot);
    expect(check.passed).toBe(true);
    expect(check.summary).toBe('two_factor_requirement_enabled=true');
    const summary = formatSummary([check]);
    expect(summary).toContain('two_factor_requirement_enabled=true');
    expect(summary).toContain('[pass]');
  });

  it('fails a fixture with the setting off', () => {
    const snapshot = loadSnapshotFromFixtures(path.join(fixtures, 'fail-2fa'));
    const check = checkOrgTwoFactor(snapshot);
    expect(check.passed).toBe(false);
    if (check.passed) throw new Error('expected fail');
    expect(check.summary).toBe('two_factor_requirement_enabled=false');
    expect(check.detail).toContain('not enabled');
    const cli = runCli(
      [
        '--fixtures-dir',
        path.join(fixtures, 'fail-2fa'),
        '--approved',
        path.join(repoRoot, DEFAULT_APPROVED_PATH),
        '--repo',
        'placeholder-org/placeholder-repo',
        '--dry-run',
      ],
      { ORG_SECURITY_APP_TOKEN: undefined, GITHUB_TOKEN: undefined },
    );
    expect(cli.status).toBe(1);
    expect(cli.stdout).toContain('two_factor_requirement_enabled=false');
    expect(cli.stdout).toContain('[fail]');
  });

  it('workflow runs daily and on workflow_dispatch', () => {
    const yaml = readFileSync(workflow, 'utf8');
    expect(yaml).toMatch(/on:\n {2}schedule:\n {4}- cron: '17 5 \* \* \*'/);
    expect(yaml).toMatch(/ {2}workflow_dispatch:/);
    expect(yaml).toMatch(/scripts\/org-security-check\.ts/);
  });
});

describe('[AC:#279/I279-2] outside collaborators and org owners', () => {
  it('passes owners covered by the owner role and no outside collaborators', () => {
    const snapshot = loadSnapshotFromFixtures(path.join(fixtures, 'pass'));
    const check = checkAccessList(snapshot, approved);
    expect(check.passed).toBe(true);
    expect(check.summary).toContain('placeholder-owner');
    expect(check.summary).toContain('outside_collaborators=none');
  });

  it('fails a fixture with an extra collaborator', () => {
    const snapshot = loadSnapshotFromFixtures(
      path.join(fixtures, 'fail-collaborator'),
    );
    const check = checkAccessList(snapshot, approved);
    expect(check.passed).toBe(false);
    if (check.passed) throw new Error('expected fail');
    expect(check.detail).toContain('outside_collaborator:placeholder-extra');
    const cli = runCli(
      [
        '--fixtures-dir',
        path.join(fixtures, 'fail-collaborator'),
        '--approved',
        path.join(repoRoot, DEFAULT_APPROVED_PATH),
        '--repo',
        'placeholder-org/placeholder-repo',
        '--dry-run',
      ],
      { ORG_SECURITY_APP_TOKEN: undefined, GITHUB_TOKEN: undefined },
    );
    expect(cli.status).toBe(1);
    expect(cli.stdout).toContain('placeholder-extra');
  });

  it('approved list holds roles or handles only, no emails', () => {
    const listed = loadApprovedAccess(
      path.join(repoRoot, DEFAULT_APPROVED_PATH),
    );
    expect(listed.roles).toEqual(['owner']);
    expect(listed.handles).toEqual([]);
    const raw = readFileSync(
      path.join(repoRoot, DEFAULT_APPROVED_PATH),
      'utf8',
    );
    expect(raw).not.toContain('@');
    expect(() =>
      parseApprovedAccess({
        roles: ['owner'],
        handles: ['owner@example.invalid'],
      }),
    ).toThrow('approved list holds roles or handles only, no emails');
    expect(() =>
      parseApprovedAccess({
        roles: ['owner@example.invalid'],
        handles: [],
      }),
    ).toThrow('approved list holds roles or handles only, no emails');
  });
});

describe('[AC:#279/I279-3] one fow-board drift issue', () => {
  it('two failing dry runs produce one issue', async () => {
    const snapshot = loadSnapshotFromFixtures(path.join(fixtures, 'fail-2fa'));
    const store = memoryStore();
    const first = await runOrgSecurityCheck({
      snapshot,
      approved,
      store,
      dryRun: false,
    });
    const second = await runOrgSecurityCheck({
      snapshot,
      approved,
      store,
      dryRun: false,
    });
    expect(first.failed).toBe(true);
    expect(second.failed).toBe(true);
    expect(store.created).toEqual([1]);
    expect(store.issues).toHaveLength(1);
    expect(store.issues[0]?.labels).toEqual([FOW_BOARD_LABEL]);
    expect(store.issues[0]?.body).toContain(DRIFT_MARKER);
    expect(store.issues[0]?.body).toContain('org-2fa');
    expect(first.drift.action).toBe('create');
    expect(second.drift.action).toBe('update');
    if (second.drift.action !== 'update') throw new Error('expected update');
    expect(second.drift.number).toBe(1);
  });

  it('does not open a second issue when one drift issue is already open', async () => {
    const snapshot = loadSnapshotFromFixtures(
      path.join(fixtures, 'fail-collaborator'),
    );
    const existing: DriftIssue = {
      number: 9,
      state: 'open',
      labels: [FOW_BOARD_LABEL],
      body: `${DRIFT_MARKER}\nold\n`,
      isPullRequest: false,
    };
    const plan = planDriftIssue(
      [existing],
      [checkOrgTwoFactor(snapshot), checkAccessList(snapshot, approved)],
    );
    expect(plan).toEqual({
      action: 'update',
      number: 9,
      body: expect.stringContaining('access-list') as string,
    });
    const store = memoryStore();
    store.issues.push(existing);
    await applyDriftPlan(store, plan);
    expect(store.created).toEqual([]);
    expect(store.issues).toHaveLength(1);
    expect(store.issues[0]?.body).toContain('placeholder-extra');
  });

  it('names the failed check in the issue title on create', () => {
    const snapshot = loadSnapshotFromFixtures(path.join(fixtures, 'fail-2fa'));
    const plan = planDriftIssue(
      [],
      [checkOrgTwoFactor(snapshot), checkAccessList(snapshot, approved)],
    );
    expect(plan.action).toBe('create');
    if (plan.action !== 'create') throw new Error('expected create');
    expect(plan.title).toBe(DRIFT_ISSUE_TITLE);
    expect(plan.body).toContain('Failed checks: org-2fa');
  });
});

describe('[AC:#279/I279-4] least permissions and read-only org scopes', () => {
  it('workflow permissions and App scopes are read-only for org data', () => {
    const yaml = readFileSync(workflow, 'utf8');
    expect(yaml).toMatch(/permissions:\n {2}contents: read\n/);
    expect(yaml).toMatch(
      /permissions:\n {6}contents: read\n {6}issues: write\n/,
    );
    expect(yaml).toMatch(/permission-organization-administration: read/);
    expect(yaml).toMatch(/permission-members: read/);
    expect(yaml).toMatch(/permission-metadata: read/);
    expect(yaml).not.toMatch(/permission-[a-z-]+: write/);
    expect(yaml).not.toMatch(/contents: write/);
    expect(yaml).not.toMatch(/pull-requests: write/);
    expect(yaml).not.toMatch(/administration: write/);
    expect(yaml).toMatch(/persist-credentials: false/);
    expect(yaml).toMatch(
      /uses: actions\/create-github-app-token@f418cff399f7aef4c2f0ad47e25ca7a6abbdd6fc/,
    );
    expect(yaml).toMatch(
      /uses: actions\/checkout@11d5960a326750d5838078e36cf38b85af677262/,
    );
    expect(yaml).toContain('vars.ORG_SECURITY_APP_CLIENT_ID');
    expect(yaml).toContain('secrets.ORG_SECURITY_APP_PRIVATE_KEY');
    expect(yaml).not.toMatch(/client-id: ['"]Iv/);
    expect(yaml).not.toMatch(/BEGIN (RSA |OPENSSH )?PRIVATE KEY/);
  });

  it('script fetches org data with GET and never patches settings', () => {
    const source = readFileSync(script, 'utf8');
    expect(source).toContain("method: 'GET'");
    expect(source).toContain('/orgs/');
    expect(source).toContain('members?role=admin');
    expect(source).toContain('collaborators?affiliation=outside');
    expect(source).not.toContain("method: 'PUT'");
    expect(source).not.toMatch(/\/orgs\/.*\/actions/);
    expect(source).not.toContain('two_factor_requirement_enabled": true');
    expect(source).toContain("'POST'");
    expect(source).toContain("'PATCH'");
    expect(source).toContain('/issues');
  });
});

describe('[AC:#279/I279-5] S11 org lines name this workflow', () => {
  it('each automated S11 org line links to this workflow', () => {
    const text = readFileSync(checklist, 'utf8');
    expect(text).toContain('.github/workflows/org-security-check.yml');
    expect(text).toMatch(
      /S11-org-2fa[\s\S]*\.github\/workflows\/org-security-check\.yml/,
    );
    expect(text).toMatch(
      /S11-org-access[\s\S]*\.github\/workflows\/org-security-check\.yml/,
    );
    expect(text).toContain('A passing run of that workflow is enough');
    expect(text).toContain('S11-neon-mfa');
    expect(text).toContain('S11-github-second-admin');
    const yaml = readFileSync(workflow, 'utf8');
    expect(yaml).toContain('name: Org security check');
  });
});

describe('App secrets unset', () => {
  it('fails with one clear sentence when App secrets are empty', () => {
    expect(() =>
      requireAppCredentials({ clientId: '', privateKey: 'x' }),
    ).toThrow(APP_SECRETS_UNSET);
    expect(() =>
      requireAppCredentials({ clientId: 'x', privateKey: '' }),
    ).toThrow(APP_SECRETS_UNSET);
    const cli = runCli(['--require-credentials'], {
      ORG_SECURITY_APP_CLIENT_ID: '',
      ORG_SECURITY_APP_PRIVATE_KEY: '',
    });
    expect(cli.status).toBe(1);
    expect(cli.stderr.trim()).toBe(APP_SECRETS_UNSET);
    expect(cli.stderr.split('\n').filter(Boolean)).toHaveLength(1);
    const yaml = readFileSync(workflow, 'utf8');
    expect(yaml).toContain('--require-credentials');
    expect(yaml).not.toMatch(/if:.*ORG_SECURITY_APP/);
  });
});

describe('passing fixture run', () => {
  it('exits 0 and writes a pass summary', async () => {
    const snapshot: OrgSnapshot = loadSnapshotFromFixtures(
      path.join(fixtures, 'pass'),
    );
    const store = memoryStore();
    const result = await runOrgSecurityCheck({
      snapshot,
      approved,
      store,
      dryRun: false,
    });
    expect(result.failed).toBe(false);
    expect(result.summary).toContain('two_factor_requirement_enabled=true');
    expect(result.summary).toContain('[pass]');
    expect(store.issues).toHaveLength(0);
    const cli = runCli(
      [
        '--fixtures-dir',
        path.join(fixtures, 'pass'),
        '--approved',
        path.join(repoRoot, DEFAULT_APPROVED_PATH),
        '--repo',
        'placeholder-org/placeholder-repo',
        '--dry-run',
      ],
      { ORG_SECURITY_APP_TOKEN: undefined, GITHUB_TOKEN: undefined },
    );
    expect(cli.status).toBe(0);
    expect(cli.stdout).toContain('[pass]');
  });
});

describe('approved list files', () => {
  it('rejects a malformed handle without writing an issue', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'org-access-'));
    const file = path.join(dir, 'bad.json');
    writeFileSync(
      file,
      `${JSON.stringify({ roles: ['owner'], handles: ['bad handle'] })}\n`,
    );
    expect(() => loadApprovedAccess(file)).toThrow('invalid handle');
  });
});
