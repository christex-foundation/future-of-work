#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const FOW_BOARD_LABEL = 'fow-board';
export const DRIFT_ISSUE_TITLE = 'Org security check failed';
export const DRIFT_MARKER = '<!-- org-security-check -->';
export const APP_SECRETS_UNSET =
  'Org security-check GitHub App secrets are unset.';
export const DEFAULT_APPROVED_PATH = 'docs/security/org-access.json';

const EMAIL_RE = /@/;
const HANDLE_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const ALLOWED_ROLES = new Set(['owner', 'outside_collaborator']);

export type AccessRole = 'owner' | 'outside_collaborator';

export type Person = {
  readonly login: string;
  readonly kind: AccessRole;
};

export type OrgSnapshot = {
  readonly twoFactorRequirementEnabled: boolean | undefined;
  readonly owners: readonly Person[];
  readonly outsideCollaborators: readonly Person[];
};

export type ApprovedAccess = {
  readonly roles: readonly AccessRole[];
  readonly handles: readonly string[];
};

export type CheckId = 'org-2fa' | 'access-list';

export type CheckResult =
  | {
      readonly id: CheckId;
      readonly passed: true;
      readonly summary: string;
    }
  | {
      readonly id: CheckId;
      readonly passed: false;
      readonly summary: string;
      readonly detail: string;
    };

export type DriftIssue = {
  readonly number: number;
  readonly state: 'open' | 'closed';
  readonly labels: readonly string[];
  readonly body: string;
  readonly isPullRequest: boolean;
};

export type DriftPlan =
  | { readonly action: 'none' }
  | { readonly action: 'create'; readonly title: string; readonly body: string }
  | {
      readonly action: 'update';
      readonly number: number;
      readonly body: string;
    };

export type IssueStore = {
  listDriftIssues: () => Promise<readonly DriftIssue[]>;
  createIssue: (input: {
    readonly title: string;
    readonly body: string;
    readonly labels: readonly string[];
  }) => Promise<{ readonly number: number }>;
  updateIssue: (number: number, body: string) => Promise<void>;
};

export type RunInput = {
  readonly snapshot: OrgSnapshot;
  readonly approved: ApprovedAccess;
  readonly store: IssueStore | undefined;
  readonly dryRun: boolean;
};

export type RunResult = {
  readonly checks: readonly CheckResult[];
  readonly failed: boolean;
  readonly summary: string;
  readonly drift: DriftPlan;
};

const asRecord = (value: unknown): Record<string, unknown> | undefined =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;

const loginOf = (value: unknown): string | undefined => {
  const rec = asRecord(value);
  const login = rec?.login;
  return typeof login === 'string' && login.length > 0 ? login : undefined;
};

const lower = (value: string): string => value.toLowerCase();

export const requireAppCredentials = (input: {
  readonly clientId: string | undefined;
  readonly privateKey: string | undefined;
}): void => {
  if (!input.clientId?.trim() || !input.privateKey?.trim()) {
    throw new Error(APP_SECRETS_UNSET);
  }
};

const isAccessRole = (value: string): value is AccessRole =>
  ALLOWED_ROLES.has(value);

export const parseApprovedAccess = (raw: unknown): ApprovedAccess => {
  const rec = asRecord(raw);
  if (!rec) {
    throw new Error('approved list must be a JSON object');
  }
  const rolesRaw = rec.roles;
  const handlesRaw = rec.handles;
  if (!Array.isArray(rolesRaw) || !Array.isArray(handlesRaw)) {
    throw new Error('approved list needs roles and handles arrays');
  }
  const roles: AccessRole[] = [];
  for (const item of rolesRaw) {
    if (typeof item !== 'string') {
      throw new Error('approved list roles must be strings');
    }
    if (EMAIL_RE.test(item)) {
      throw new Error('approved list holds roles or handles only, no emails');
    }
    if (!isAccessRole(item)) {
      throw new Error(`approved list has unknown role: ${item}`);
    }
    roles.push(item);
  }
  const handles: string[] = [];
  for (const item of handlesRaw) {
    if (typeof item !== 'string') {
      throw new Error('approved list handles must be strings');
    }
    if (EMAIL_RE.test(item)) {
      throw new Error('approved list holds roles or handles only, no emails');
    }
    if (!HANDLE_RE.test(item)) {
      throw new Error(`approved list has invalid handle: ${item}`);
    }
    handles.push(lower(item));
  }
  return { roles, handles };
};

export const loadApprovedAccess = (filePath: string): ApprovedAccess => {
  const parsed: unknown = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  return parseApprovedAccess(parsed);
};

export const parseOrgSnapshot = (
  org: unknown,
  members: unknown,
  collaborators: unknown,
): OrgSnapshot => {
  const orgRec = asRecord(org);
  if (!orgRec) {
    throw new Error('org payload must be a JSON object');
  }
  const twoFactor = orgRec.two_factor_requirement_enabled;
  if (twoFactor !== true && twoFactor !== false && twoFactor !== undefined) {
    throw new Error('org two_factor_requirement_enabled is not a boolean');
  }
  if (!Array.isArray(members)) {
    throw new Error('members payload must be a JSON array');
  }
  if (!Array.isArray(collaborators)) {
    throw new Error('collaborators payload must be a JSON array');
  }
  const owners: Person[] = [];
  for (const row of members) {
    const login = loginOf(row);
    if (!login) {
      throw new Error('member is missing login');
    }
    owners.push({ login, kind: 'owner' });
  }
  const outsideCollaborators: Person[] = [];
  for (const row of collaborators) {
    const login = loginOf(row);
    if (!login) {
      throw new Error('collaborator is missing login');
    }
    outsideCollaborators.push({ login, kind: 'outside_collaborator' });
  }
  return {
    twoFactorRequirementEnabled:
      twoFactor === undefined ? undefined : twoFactor,
    owners,
    outsideCollaborators,
  };
};

export const loadSnapshotFromFixtures = (dir: string): OrgSnapshot => {
  const read = (name: string): unknown =>
    JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')) as unknown;
  return parseOrgSnapshot(
    read('org.json'),
    read('members.json'),
    read('collaborators.json'),
  );
};

export const checkOrgTwoFactor = (snapshot: OrgSnapshot): CheckResult => {
  const value = snapshot.twoFactorRequirementEnabled;
  const shown = value === undefined ? 'missing' : String(value);
  const summary = `two_factor_requirement_enabled=${shown}`;
  if (value === true) {
    return { id: 'org-2fa', passed: true, summary };
  }
  return {
    id: 'org-2fa',
    passed: false,
    summary,
    detail: 'organisation two-factor requirement is not enabled',
  };
};

const isApproved = (person: Person, approved: ApprovedAccess): boolean => {
  if (approved.handles.includes(lower(person.login))) return true;
  return approved.roles.includes(person.kind);
};

export const checkAccessList = (
  snapshot: OrgSnapshot,
  approved: ApprovedAccess,
): CheckResult => {
  const owners = snapshot.owners.map((person) => person.login).join(', ');
  const outside = snapshot.outsideCollaborators
    .map((person) => person.login)
    .join(', ');
  const summary = `owners=${owners || 'none'}; outside_collaborators=${outside || 'none'}`;
  const extras: string[] = [];
  for (const person of [...snapshot.owners, ...snapshot.outsideCollaborators]) {
    if (!isApproved(person, approved)) {
      extras.push(`${person.kind}:${person.login}`);
    }
  }
  if (extras.length === 0) {
    return { id: 'access-list', passed: true, summary };
  }
  return {
    id: 'access-list',
    passed: false,
    summary,
    detail: `unapproved access: ${extras.join(', ')}`,
  };
};

export const runChecks = (
  snapshot: OrgSnapshot,
  approved: ApprovedAccess,
): readonly CheckResult[] => [
  checkOrgTwoFactor(snapshot),
  checkAccessList(snapshot, approved),
];

export const formatSummary = (checks: readonly CheckResult[]): string => {
  const lines = ['## Org security check', ''];
  for (const check of checks) {
    const mark = check.passed ? 'pass' : 'fail';
    const extra =
      check.passed || check.detail.length === 0 ? '' : ` (${check.detail})`;
    lines.push(`- ${check.id}: ${check.summary} [${mark}]${extra}`);
  }
  lines.push('');
  return `${lines.join('\n')}\n`;
};

export const driftIssueBody = (checks: readonly CheckResult[]): string => {
  const failed = checks.filter((check) => !check.passed);
  const names = failed.map((check) => check.id).join(', ');
  const details = failed
    .map((check) => `- ${check.id}: ${check.summary}. ${check.detail}`)
    .join('\n');
  return `${DRIFT_MARKER}\nFailed checks: ${names}\n\n${details}\n`;
};

export const isDriftIssue = (issue: DriftIssue): boolean =>
  !issue.isPullRequest &&
  issue.state === 'open' &&
  issue.labels.includes(FOW_BOARD_LABEL) &&
  issue.body.includes(DRIFT_MARKER);

export const planDriftIssue = (
  issues: readonly DriftIssue[],
  checks: readonly CheckResult[],
): DriftPlan => {
  if (checks.every((check) => check.passed)) {
    return { action: 'none' };
  }
  const body = driftIssueBody(checks);
  const existing = issues.find(isDriftIssue);
  if (existing) {
    return { action: 'update', number: existing.number, body };
  }
  return { action: 'create', title: DRIFT_ISSUE_TITLE, body };
};

export const applyDriftPlan = async (
  store: IssueStore,
  plan: DriftPlan,
): Promise<void> => {
  switch (plan.action) {
    case 'none':
      return;
    case 'create':
      await store.createIssue({
        title: plan.title,
        body: plan.body,
        labels: [FOW_BOARD_LABEL],
      });
      return;
    case 'update':
      await store.updateIssue(plan.number, plan.body);
      return;
  }
};

export const runOrgSecurityCheck = async (
  input: RunInput,
): Promise<RunResult> => {
  const checks = runChecks(input.snapshot, input.approved);
  const failed = checks.some((check) => !check.passed);
  const summary = formatSummary(checks);
  const openIssues = input.store ? await input.store.listDriftIssues() : [];
  const drift = planDriftIssue(openIssues, checks);
  if (!input.dryRun && input.store) {
    await applyDriftPlan(input.store, drift);
  }
  return { checks, failed, summary, drift };
};

const argValue = (flag: string): string | undefined => {
  const index = process.argv.indexOf(flag);
  if (index < 0) return undefined;
  const value = process.argv[index + 1];
  if (value === undefined || value.startsWith('--')) return undefined;
  return value;
};

const githubGet = async (
  apiUrl: string,
  token: string,
  resource: string,
): Promise<unknown> => {
  const response = await fetch(`${apiUrl}${resource}`, {
    method: 'GET',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'future-of-work-org-security-check',
    },
  });
  if (!response.ok) {
    throw new Error(`github ${response.status} GET ${resource}`);
  }
  return response.json();
};

const githubSend = async (
  apiUrl: string,
  token: string,
  resource: string,
  method: 'POST' | 'PATCH',
  body: unknown,
): Promise<unknown> => {
  const response = await fetch(`${apiUrl}${resource}`, {
    method,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'future-of-work-org-security-check',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`github ${response.status} ${method} ${resource}`);
  }
  if (response.status === 204) return undefined;
  return response.json();
};

const listPages = async (
  apiUrl: string,
  token: string,
  resource: string,
): Promise<unknown[]> => {
  const rows: unknown[] = [];
  const join = resource.includes('?') ? '&' : '?';
  for (let page = 1; page <= 20; page += 1) {
    const chunk = await githubGet(
      apiUrl,
      token,
      `${resource}${join}per_page=100&page=${page}`,
    );
    if (!Array.isArray(chunk) || chunk.length === 0) break;
    rows.push(...chunk);
    if (chunk.length < 100) break;
  }
  return rows;
};

export const fetchOrgSnapshot = async (input: {
  readonly apiUrl: string;
  readonly token: string;
  readonly owner: string;
  readonly repo: string;
}): Promise<OrgSnapshot> => {
  const org = await githubGet(
    input.apiUrl,
    input.token,
    `/orgs/${input.owner}`,
  );
  const members = await listPages(
    input.apiUrl,
    input.token,
    `/orgs/${input.owner}/members?role=admin`,
  );
  const collaborators = await listPages(
    input.apiUrl,
    input.token,
    `/repos/${input.owner}/${input.repo}/collaborators?affiliation=outside`,
  );
  return parseOrgSnapshot(org, members, collaborators);
};

type IssueJson = {
  readonly number: number;
  readonly state: 'open' | 'closed';
  readonly labels: readonly ({ readonly name: string } | string)[];
  readonly body: string | null;
  readonly pull_request?: unknown;
};

const labelName = (label: { readonly name: string } | string): string =>
  typeof label === 'string' ? label : label.name;

const githubIssueStore = (
  apiUrl: string,
  token: string,
  owner: string,
  repo: string,
): IssueStore => ({
  listDriftIssues: async () => {
    const issues: DriftIssue[] = [];
    for (let page = 1; page <= 20; page += 1) {
      const rows = (await githubGet(
        apiUrl,
        token,
        `/repos/${owner}/${repo}/issues?state=open&labels=${FOW_BOARD_LABEL}&per_page=100&page=${page}`,
      )) as readonly IssueJson[];
      if (!Array.isArray(rows) || rows.length === 0) break;
      for (const row of rows) {
        issues.push({
          number: row.number,
          state: row.state,
          labels: row.labels.map(labelName),
          body: row.body ?? '',
          isPullRequest: row.pull_request !== undefined,
        });
      }
      if (rows.length < 100) break;
    }
    return issues;
  },
  createIssue: async (input) => {
    const created = (await githubSend(
      apiUrl,
      token,
      `/repos/${owner}/${repo}/issues`,
      'POST',
      {
        title: input.title,
        body: input.body,
        labels: input.labels,
      },
    )) as IssueJson;
    return { number: created.number };
  },
  updateIssue: async (number, body) => {
    await githubSend(
      apiUrl,
      token,
      `/repos/${owner}/${repo}/issues/${number}`,
      'PATCH',
      { body },
    );
  },
});

const writeSummary = (text: string): void => {
  const file = process.env.GITHUB_STEP_SUMMARY;
  if (!file) return;
  fs.appendFileSync(file, text);
};

const repoParts = (
  repo: string,
): { readonly owner: string; readonly name: string } => {
  const [owner, name] = repo.split('/');
  if (!owner || !name) {
    throw new Error('GITHUB_REPOSITORY must be owner/name');
  }
  return { owner, name };
};

const main = async (): Promise<void> => {
  if (process.argv.includes('--require-credentials')) {
    requireAppCredentials({
      clientId: process.env.ORG_SECURITY_APP_CLIENT_ID,
      privateKey: process.env.ORG_SECURITY_APP_PRIVATE_KEY,
    });
    return;
  }

  const repoArg = argValue('--repo') ?? process.env.GITHUB_REPOSITORY ?? '';
  const { owner, name } = repoParts(repoArg);
  const approvedPath = argValue('--approved') ?? DEFAULT_APPROVED_PATH;
  const fixturesDir = argValue('--fixtures-dir');
  const dryRun = process.argv.includes('--dry-run');
  const approved = loadApprovedAccess(approvedPath);
  const apiUrl = (
    process.env.GITHUB_API_URL ?? 'https://api.github.com'
  ).replace(/\/$/, '');
  const appToken =
    argValue('--app-token') ?? process.env.ORG_SECURITY_APP_TOKEN ?? '';
  const issuesToken =
    argValue('--issues-token') ?? process.env.GITHUB_TOKEN ?? '';

  const snapshot = fixturesDir
    ? loadSnapshotFromFixtures(fixturesDir)
    : await fetchOrgSnapshot({
        apiUrl,
        token: appToken,
        owner,
        repo: name,
      });

  const store =
    dryRun || issuesToken.length === 0
      ? undefined
      : githubIssueStore(apiUrl, issuesToken, owner, name);

  const result = await runOrgSecurityCheck({
    snapshot,
    approved,
    store,
    dryRun,
  });
  process.stdout.write(result.summary);
  if (dryRun) {
    process.stdout.write(`${JSON.stringify(result.drift)}\n`);
  }
  writeSummary(result.summary);
  if (result.failed) {
    process.exitCode = 1;
  }
};

const isCli =
  process.argv[1] !== undefined &&
  fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);

if (isCli) {
  main().catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : error}\n`);
    process.exitCode = 1;
  });
}
