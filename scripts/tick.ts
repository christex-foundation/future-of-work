#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { isAcId, parseAcIds, tickableAcIds } from './parse-ac.ts';

export const FOW_BOARD_LABEL = 'fow-board';
export const DEVELOP_ACCEPTANCE_ARTIFACT = 'develop-acceptance-report';

const CHECKBOX_RE = /^(\s*- )\[([ xX])\] (\S+)(.*)$/;
const MANUAL_RE = /\(manual:[^)]*\)/;
const ROLLUP_RE = /\(rollup:\s*([^)]*)\)/;
const TESTCASE_RE = /<testcase\b([^>]*?)(?:\s*\/>|>([\s\S]*?)<\/testcase>)/g;
const ATTR_RE = /([A-Za-z_:][\w:.-]*)\s*=\s*"([^"]*)"/g;
const OTHER_PROJECT_RE = /dthp|mitchel/i;
const DEVELOP_REFS = new Set(['develop', 'refs/heads/develop']);
const HEX_SHA_RE = /^[0-9a-f]{7,40}$/i;
const TICK_SHA_MARKER_RE = /<!-- tick-sha:([0-9a-f]{7,40}) -->/gi;

export type IdStatus = 'pass' | 'fail' | 'untested';

export type TestCaseResult = {
  readonly title: string;
  readonly passed: boolean;
};

export type CheckboxKind = 'leaf' | 'manual' | 'rollup';

export type Checkbox = {
  readonly id: string;
  readonly checked: boolean;
  readonly kind: CheckboxKind;
  readonly children: readonly string[];
};

export type IssueSnapshot = {
  readonly number: number;
  readonly state: 'open' | 'closed';
  readonly labels: readonly string[];
  readonly body: string;
  readonly isPullRequest: boolean;
};

export type IssuePlan = {
  readonly number: number;
  readonly nextBody: string;
  readonly bodyChanged: boolean;
  readonly nextState: 'open' | 'closed';
  readonly stateChanged: boolean;
  readonly comment: string | undefined;
  readonly failingIds: readonly string[];
  readonly unknownChildren: readonly string[];
};

export type GateInput = {
  readonly eventName: string;
  readonly sha: string;
  readonly developHead: string | undefined;
  readonly shaIsAncestorOfDevelop: boolean;
};

export type CiRun = {
  readonly databaseId: number;
  readonly status: string;
  readonly conclusion: string | undefined;
};

export type StagingCandidate = {
  readonly ref: string;
  readonly environment: string;
  readonly state: string;
};

export type GateResult = {
  readonly run: boolean;
  readonly reason: string;
};

export type StaleTickDecision =
  | { readonly skip: false }
  | { readonly skip: true; readonly reason: string };

export type IssueStore = {
  listFowBoardIssues: () => Promise<readonly IssueSnapshot[]>;
  updateIssue: (patch: {
    readonly number: number;
    readonly body: string | undefined;
    readonly state: 'open' | 'closed' | undefined;
  }) => Promise<void>;
  createComment: (number: number, body: string) => Promise<void>;
};

const decodeXml = (value: string): string =>
  value
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replaceAll('&amp;', '&');

const attrsOf = (raw: string): Record<string, string> => {
  const attrs: Record<string, string> = {};
  ATTR_RE.lastIndex = 0;
  let match = ATTR_RE.exec(raw);
  while (match) {
    const key = match[1];
    const value = match[2];
    if (key && value !== undefined) attrs[key] = decodeXml(value);
    match = ATTR_RE.exec(raw);
  }
  return attrs;
};

export const parseJunit = (xml: string): readonly TestCaseResult[] => {
  const cases: TestCaseResult[] = [];
  TESTCASE_RE.lastIndex = 0;
  let match = TESTCASE_RE.exec(xml);
  while (match) {
    const attrs = attrsOf(match[1] ?? '');
    const title = `${attrs.classname ?? ''} ${attrs.name ?? ''}`.trim();
    const inner = match[2] ?? '';
    const failed = /<(?:failure|error|skipped)\b/.test(inner);
    cases.push({ title, passed: !failed });
    match = TESTCASE_RE.exec(xml);
  }
  return cases;
};

/**
 * Acceptance JUnit may tick (all tickable tests for an ID passed).
 * ci JUnit may only fail an ID (untick). Untested IDs stay untested.
 */
export const mergeResults = (input: {
  readonly acceptance: readonly TestCaseResult[];
  readonly ci: readonly TestCaseResult[];
}): ReadonlyMap<string, IdStatus> => {
  const failed = new Set<string>();
  const acceptancePassed = new Set<string>();
  for (const test of input.acceptance) {
    for (const id of tickableAcIds(test.title)) {
      if (test.passed) acceptancePassed.add(id);
      else failed.add(id);
    }
  }
  for (const test of input.ci) {
    for (const id of parseAcIds(test.title)) {
      if (!test.passed) failed.add(id);
    }
  }
  const statuses = new Map<string, IdStatus>();
  for (const id of failed) statuses.set(id, 'fail');
  for (const id of acceptancePassed) {
    if (!statuses.has(id)) statuses.set(id, 'pass');
  }
  return statuses;
};

export const parseCheckboxes = (body: string): readonly Checkbox[] => {
  const boxes: Checkbox[] = [];
  for (const raw of body.split(/\r?\n/)) {
    const match = CHECKBOX_RE.exec(raw);
    if (!match) continue;
    const id = match[3];
    if (!id || !isAcId(id)) continue;
    const rest = match[4] ?? '';
    const rollup = ROLLUP_RE.exec(rest);
    const children = (rollup?.[1] ?? '')
      .split(',')
      .map((part) => part.trim())
      .filter((part) => part.length > 0);
    const kind: CheckboxKind = MANUAL_RE.test(rest)
      ? 'manual'
      : children.length > 0
        ? 'rollup'
        : 'leaf';
    boxes.push({
      id,
      checked: (match[2] ?? ' ').trim().toLowerCase() === 'x',
      kind,
      children,
    });
  }
  return boxes;
};

/** True when the XML ends with a closing testsuites or testsuite tag. */
export const acceptanceJunitComplete = (xml: string): boolean => {
  const trimmed = xml.trim();
  if (trimmed.length === 0) return false;
  return (
    /<\/testsuites>\s*$/i.test(trimmed) || /<\/testsuite>\s*$/i.test(trimmed)
  );
};

export const requireAcceptanceCases = (
  xmls: readonly string[],
): readonly TestCaseResult[] => {
  if (xmls.length === 0) {
    throw new Error('acceptance junit is missing');
  }
  const cases: TestCaseResult[] = [];
  for (const xml of xmls) {
    if (!acceptanceJunitComplete(xml)) {
      throw new Error('acceptance junit is truncated');
    }
    cases.push(...parseJunit(xml));
  }
  if (cases.length === 0) {
    throw new Error('acceptance junit has no test cases');
  }
  return cases;
};

/**
 * Fail closed when the Playwright JSON report is missing, empty, or `{}`.
 */
export const requireAcceptanceReport = (
  reportJson: string | undefined,
): void => {
  if (reportJson === undefined) {
    throw new Error('acceptance report is missing');
  }
  if (reportJson.trim() === '') {
    throw new Error('acceptance report is empty');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(reportJson) as unknown;
  } catch {
    throw new Error('acceptance report is empty');
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('acceptance report is empty');
  }
  if (Object.keys(parsed).length === 0) {
    throw new Error('acceptance report is empty');
  }
};

export const formatDryRun = (plans: readonly IssuePlan[]): string => {
  const changes = plans
    .filter(
      (plan) =>
        plan.bodyChanged || plan.stateChanged || plan.comment !== undefined,
    )
    .map((plan) => ({
      number: plan.number,
      bodyChanged: plan.bodyChanged,
      stateChanged: plan.stateChanged,
      comment: plan.comment !== undefined,
      failingIds: plan.failingIds,
      unknownChildren: plan.unknownChildren,
    }));
  return `${JSON.stringify(changes)}\n`;
};

const applyMarks = (
  body: string,
  checked: ReadonlyMap<string, boolean>,
): string =>
  body
    .split('\n')
    .map((line) => {
      const match = CHECKBOX_RE.exec(line.replace(/\r$/, ''));
      if (!match) return line;
      const id = match[3];
      if (!id || !checked.has(id)) return line;
      const mark = checked.get(id) ? 'x' : ' ';
      const ending = line.endsWith('\r') ? '\r' : '';
      return `${match[1]}[${mark}] ${id}${match[4] ?? ''}${ending}`;
    })
    .join('\n');

export const reopenComment = (ids: readonly string[]): string =>
  `Tick: reopened because these boxes are unticked: ${ids.join(', ')}`;

export const gitIsAncestor = (commit: string, of: string): boolean => {
  const result = spawnSync('git', ['merge-base', '--is-ancestor', commit, of], {
    encoding: 'utf8',
  });
  return result.status === 0;
};

export const gateExitCode = (result: GateResult): number =>
  result.run ? 0 : 1;

export const compareStatusIsAncestor = (status: string): boolean =>
  status === 'identical' || status === 'behind';

export const pickSuccessfulCiRun = (
  runs: readonly CiRun[],
): CiRun | undefined =>
  runs.find(
    (run) => run.status === 'completed' && run.conclusion === 'success',
  );

export const isUsableStagingDeployment = (
  candidate: StagingCandidate,
): boolean =>
  candidate.state === 'success' &&
  DEVELOP_REFS.has(candidate.ref) &&
  !OTHER_PROJECT_RE.test(candidate.environment);

export const shouldRunTick = (input: GateInput): GateResult => {
  if (!HEX_SHA_RE.test(input.sha)) {
    return { run: false, reason: 'bad-sha' };
  }
  if (!HEX_SHA_RE.test(input.developHead ?? '')) {
    return { run: false, reason: 'empty-develop-head' };
  }
  if (!input.shaIsAncestorOfDevelop) {
    return { run: false, reason: 'not-on-develop' };
  }
  if (input.eventName !== 'push') {
    return { run: false, reason: 'wrong-event' };
  }
  if (input.developHead && input.sha !== input.developHead) {
    return { run: true, reason: 'develop-sha' };
  }
  return { run: true, reason: 'develop-head' };
};

export const isTickableIssue = (issue: IssueSnapshot): boolean =>
  !issue.isPullRequest && issue.labels.includes(FOW_BOARD_LABEL);

export const tickShaMarker = (sha: string): string =>
  `<!-- tick-sha:${sha.toLowerCase()} -->`;

export const parseTickShas = (body: string): readonly string[] => {
  const shas: string[] = [];
  TICK_SHA_MARKER_RE.lastIndex = 0;
  let match = TICK_SHA_MARKER_RE.exec(body);
  while (match) {
    const sha = match[1];
    if (sha) shas.push(sha.toLowerCase());
    match = TICK_SHA_MARKER_RE.exec(body);
  }
  return shas;
};

export const applyTickShaMarker = (body: string, sha: string): string => {
  const marker = tickShaMarker(sha);
  if (/<!-- tick-sha:([0-9a-f]{7,40}) -->/i.test(body)) {
    return body.replace(/<!-- tick-sha:([0-9a-f]{7,40}) -->/gi, marker);
  }
  const trimmed = body.replace(/(?:\r?\n)+$/u, '');
  if (trimmed.length === 0) return `${marker}\n`;
  return `${trimmed}\n\n${marker}\n`;
};

export const shouldSkipStaleTick = (input: {
  readonly tickSha: string;
  readonly developHead: string;
  readonly recordedShas: readonly string[];
  readonly isAncestor: (commit: string, of: string) => boolean;
}): StaleTickDecision => {
  if (!HEX_SHA_RE.test(input.tickSha) || !HEX_SHA_RE.test(input.developHead)) {
    return { skip: true, reason: 'bad-sha' };
  }
  if (!input.isAncestor(input.tickSha, input.developHead)) {
    return { skip: true, reason: 'tick-sha-not-on-develop' };
  }
  for (const recorded of input.recordedShas) {
    if (!HEX_SHA_RE.test(recorded)) continue;
    if (recorded.toLowerCase() === input.tickSha.toLowerCase()) continue;
    if (input.isAncestor(input.tickSha, recorded)) {
      return { skip: true, reason: 'newer-sha-already-ticked' };
    }
  }
  return { skip: false };
};

const fetchDevelopHead = (): string => {
  const fetched = spawnSync(
    'git',
    [
      'fetch',
      '--no-tags',
      'origin',
      '+refs/heads/develop:refs/remotes/origin/develop',
    ],
    { encoding: 'utf8' },
  );
  if (fetched.status !== 0) {
    throw new Error('failed to fetch origin/develop');
  }
  const parsed = spawnSync(
    'git',
    ['rev-parse', '--verify', 'refs/remotes/origin/develop'],
    { encoding: 'utf8' },
  );
  const head = parsed.stdout.trim();
  if (parsed.status !== 0 || !HEX_SHA_RE.test(head)) {
    throw new Error('DEVELOP_HEAD is empty');
  }
  return head;
};

export const planIssues = (
  issues: readonly IssueSnapshot[],
  statuses: ReadonlyMap<string, IdStatus>,
  tickSha = '',
): readonly IssuePlan[] => {
  const board = issues.filter(isTickableIssue);
  const allIds = new Set<string>();
  for (const issue of board) {
    for (const box of parseCheckboxes(issue.body)) allIds.add(box.id);
  }

  const desired = new Map<string, boolean>();
  const unknown = new Set<string>();
  const currentAllTicked = new Map<string, boolean>();
  for (const issue of board) {
    for (const box of parseCheckboxes(issue.body)) {
      if (box.kind === 'rollup') continue;
      const prev = currentAllTicked.get(box.id);
      currentAllTicked.set(
        box.id,
        prev === undefined ? box.checked : prev && box.checked,
      );
      if (box.kind === 'manual') continue;
      const status = statuses.get(box.id) ?? 'untested';
      if (status === 'untested') continue;
      desired.set(box.id, status === 'pass');
    }
  }

  const isTicked = (id: string): boolean => {
    const fromResult = desired.get(id);
    if (fromResult !== undefined) return fromResult;
    return currentAllTicked.get(id) === true;
  };

  let changed = true;
  let guard = 0;
  while (changed && guard < 32) {
    changed = false;
    guard += 1;
    for (const issue of board) {
      for (const box of parseCheckboxes(issue.body)) {
        if (box.kind !== 'rollup') continue;
        const missing = box.children.filter((id) => !allIds.has(id));
        for (const id of missing) unknown.add(id);
        const next =
          missing.length === 0 && box.children.every((id) => isTicked(id));
        if (desired.get(box.id) !== next) {
          desired.set(box.id, next);
          changed = true;
        }
      }
    }
  }

  return board.map((issue) => {
    const boxes = parseCheckboxes(issue.body);
    if (boxes.length === 0) {
      return {
        number: issue.number,
        nextBody: issue.body,
        bodyChanged: false,
        nextState: issue.state,
        stateChanged: false,
        comment: undefined,
        failingIds: [],
        unknownChildren: [],
      };
    }
    const unknownChildren = [
      ...new Set(
        boxes.flatMap((box) =>
          box.kind === 'rollup'
            ? box.children.filter((id) => !allIds.has(id))
            : [],
        ),
      ),
    ];
    const edits = new Map<string, boolean>();
    for (const box of boxes) {
      const next = desired.get(box.id);
      if (next !== undefined && next !== box.checked) {
        edits.set(box.id, next);
      }
    }
    const marked = applyMarks(issue.body, edits);
    const nextBody =
      HEX_SHA_RE.test(tickSha) && marked !== issue.body
        ? applyTickShaMarker(marked, tickSha)
        : marked;
    const allTicked = boxes.every(
      (box) => (desired.get(box.id) ?? box.checked) === true,
    );
    const failingIds = boxes
      .filter((box) => box.kind !== 'manual' && statuses.get(box.id) === 'fail')
      .map((box) => box.id);
    const failedTickedIds = boxes
      .filter(
        (box) =>
          box.kind !== 'manual' &&
          box.checked &&
          statuses.get(box.id) === 'fail',
      )
      .map((box) => box.id);
    let nextState: 'open' | 'closed' = issue.state;
    if (allTicked) nextState = 'closed';
    else if (failedTickedIds.length > 0) nextState = 'open';
    const reopen = issue.state === 'closed' && nextState === 'open';
    return {
      number: issue.number,
      nextBody,
      bodyChanged: nextBody !== issue.body,
      nextState,
      stateChanged: nextState !== issue.state,
      comment: reopen ? reopenComment(failedTickedIds) : undefined,
      failingIds,
      unknownChildren,
    };
  });
};

export const applyPlans = async (
  store: IssueStore,
  plans: readonly IssuePlan[],
): Promise<{
  readonly edits: number;
  readonly unknownChildren: readonly string[];
}> => {
  let edits = 0;
  const unknown = new Set<string>();
  for (const plan of plans) {
    for (const id of plan.unknownChildren) unknown.add(id);
    if (!plan.bodyChanged && !plan.stateChanged && !plan.comment) continue;
    await store.updateIssue({
      number: plan.number,
      body: plan.bodyChanged ? plan.nextBody : undefined,
      state: plan.stateChanged ? plan.nextState : undefined,
    });
    if (plan.comment) await store.createComment(plan.number, plan.comment);
    edits += 1;
  }
  return { edits, unknownChildren: [...unknown] };
};

const argValue = (flag: string): string | undefined => {
  const index = process.argv.indexOf(flag);
  if (index < 0) return undefined;
  const value = process.argv[index + 1];
  return value && !value.startsWith('--') ? value : undefined;
};

const collectXml = (dir: string): string[] => {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  const walk = (current: string): void => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.xml'))
        out.push(fs.readFileSync(full, 'utf8'));
    }
  };
  walk(dir);
  return out;
};

const readReportJson = (file: string): string | undefined => {
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return undefined;
  return fs.readFileSync(file, 'utf8');
};

const api = async (
  repo: string,
  token: string,
  resource: string,
  init: RequestInit,
): Promise<unknown> => {
  const response = await fetch(
    `https://api.github.com/repos/${repo}${resource}`,
    {
      ...init,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'future-of-work-tick',
        ...(init.headers ?? {}),
      },
    },
  );
  if (!response.ok) {
    throw new Error(`github ${response.status}`);
  }
  if (response.status === 204) return undefined;
  return response.json();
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

const githubStore = (repo: string, token: string): IssueStore => ({
  listFowBoardIssues: async () => {
    const issues: IssueSnapshot[] = [];
    for (let page = 1; page <= 20; page += 1) {
      const rows = (await api(
        repo,
        token,
        `/issues?state=all&labels=${FOW_BOARD_LABEL}&per_page=100&page=${page}`,
        { method: 'GET' },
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
  updateIssue: async (patch) => {
    const body: Record<string, string> = {};
    if (patch.body !== undefined) body.body = patch.body;
    if (patch.state !== undefined) {
      body.state = patch.state;
      if (patch.state === 'closed') body.state_reason = 'completed';
    }
    await api(repo, token, `/issues/${patch.number}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  },
  createComment: async (number, text) => {
    await api(repo, token, `/issues/${number}/comments`, {
      method: 'POST',
      body: JSON.stringify({ body: text }),
    });
  },
});

const writeOutput = (key: string, value: string): void => {
  const file = process.env.GITHUB_OUTPUT;
  if (!file) return;
  fs.appendFileSync(file, `${key}=${value}\n`);
};

const asRecord = (value: unknown): Record<string, unknown> | undefined =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;

const parseCiRuns = (value: unknown): readonly CiRun[] => {
  if (!Array.isArray(value)) return [];
  const runs: CiRun[] = [];
  for (const row of value) {
    const rec = asRecord(row);
    if (!rec) continue;
    const databaseId = rec.databaseId;
    const status = rec.status;
    const conclusion = rec.conclusion;
    if (typeof databaseId !== 'number' || typeof status !== 'string') continue;
    runs.push({
      databaseId,
      status,
      conclusion: typeof conclusion === 'string' ? conclusion : undefined,
    });
  }
  return runs;
};

const waitMs = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const waitForStaging = async (
  repo: string,
  token: string,
  sha: string,
): Promise<void> => {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const rows = (await api(
      repo,
      token,
      `/deployments?sha=${encodeURIComponent(sha)}&per_page=20`,
      { method: 'GET' },
    )) as unknown;
    const list = Array.isArray(rows) ? rows : [];
    for (const row of list) {
      const rec = asRecord(row);
      if (!rec || typeof rec.id !== 'number') continue;
      const ref = typeof rec.ref === 'string' ? rec.ref : '';
      const environment =
        typeof rec.environment === 'string' ? rec.environment : '';
      const statuses = (await api(
        repo,
        token,
        `/deployments/${rec.id}/statuses?per_page=1`,
        { method: 'GET' },
      )) as unknown;
      const latest = Array.isArray(statuses)
        ? asRecord(statuses[0])
        : undefined;
      const state = typeof latest?.state === 'string' ? latest.state : '';
      if (isUsableStagingDeployment({ ref, environment, state })) {
        process.stdout.write('tick staging-ready\n');
        return;
      }
    }
    await waitMs(15_000);
  }
  throw new Error('no successful develop staging deployment for this sha');
};

const main = async (): Promise<void> => {
  if (process.argv.includes('--assert-acceptance')) {
    const file = argValue('--assert-acceptance');
    if (!file) {
      throw new Error('usage: --assert-acceptance <junit.xml>');
    }
    requireAcceptanceCases([fs.readFileSync(file, 'utf8')]);
    requireAcceptanceReport(
      readReportJson(path.join(path.dirname(file), 'report.json')),
    );
    return;
  }

  if (process.argv.includes('--pick-ci-run')) {
    const raw = fs.readFileSync(0, 'utf8');
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw) as unknown;
    } catch {
      process.stderr.write('no successful ci run\n');
      process.exitCode = 1;
      return;
    }
    const picked = pickSuccessfulCiRun(parseCiRuns(parsed));
    if (!picked) {
      process.stderr.write('no successful ci run\n');
      process.exitCode = 1;
      return;
    }
    process.stdout.write(`${picked.databaseId}\n`);
    return;
  }

  if (process.argv.includes('--wait-staging')) {
    const sha = process.env.TICK_SHA ?? '';
    const repo = process.env.GITHUB_REPOSITORY ?? '';
    const token = process.env.GITHUB_TOKEN ?? '';
    if (!HEX_SHA_RE.test(sha) || !repo) {
      throw new Error('TICK_SHA and GITHUB_REPOSITORY are required');
    }
    await waitForStaging(repo, token, sha);
    return;
  }

  if (process.argv.includes('--gate')) {
    const sha = process.env.TICK_SHA ?? '';
    const developHead = process.env.DEVELOP_HEAD ?? '';
    const eventName = process.env.EVENT_NAME ?? '';
    const shaIsAncestorOfDevelop =
      HEX_SHA_RE.test(sha) &&
      HEX_SHA_RE.test(developHead) &&
      gitIsAncestor(sha, developHead);
    const result = shouldRunTick({
      eventName,
      sha,
      developHead,
      shaIsAncestorOfDevelop,
    });
    process.stdout.write(`tick sha=${sha} ${result.reason}\n`);
    if (result.reason === 'not-on-develop') {
      process.stderr.write(
        'sha is not reachable from origin/develop; refusing to tick from a feature branch\n',
      );
    } else if (result.reason === 'empty-develop-head') {
      process.stderr.write('DEVELOP_HEAD is empty; refusing to tick\n');
    } else if (!result.run) {
      process.stderr.write(`tick refused: ${result.reason}\n`);
    }
    writeOutput('run', result.run ? 'true' : 'false');
    writeOutput('reason', result.reason);
    process.exitCode = gateExitCode(result);
    return;
  }

  const acceptanceDir = argValue('--acceptance-dir');
  const ciDir = argValue('--ci-dir');
  const repo = argValue('--repo') ?? process.env.GITHUB_REPOSITORY ?? '';
  const token = argValue('--token') ?? process.env.GITHUB_TOKEN ?? '';
  const dryRun = process.argv.includes('--dry-run');
  if (!acceptanceDir || !ciDir || !repo) {
    throw new Error(
      'usage: --acceptance-dir <dir> --ci-dir <dir> --repo <owner/name>',
    );
  }

  const tickSha = process.env.TICK_SHA ?? '';
  if (!HEX_SHA_RE.test(tickSha)) {
    throw new Error('TICK_SHA is missing');
  }
  const acceptanceCases = requireAcceptanceCases(collectXml(acceptanceDir));
  requireAcceptanceReport(
    readReportJson(path.join(acceptanceDir, 'report.json')),
  );
  const statuses = mergeResults({
    acceptance: acceptanceCases,
    ci: collectXml(ciDir).flatMap(parseJunit),
  });
  const store = githubStore(repo, token);
  const issues = await store.listFowBoardIssues();
  const developHead = fetchDevelopHead();
  const stale = shouldSkipStaleTick({
    tickSha,
    developHead,
    recordedShas: issues.flatMap((issue) => parseTickShas(issue.body)),
    isAncestor: gitIsAncestor,
  });
  if (stale.skip) {
    process.stdout.write(`tick skip=${stale.reason} sha=${tickSha}\n`);
    return;
  }
  const plans = planIssues(issues, statuses, tickSha);
  if (dryRun) {
    process.stdout.write(formatDryRun(plans));
    return;
  }
  const applied = await applyPlans(store, plans);
  process.stdout.write(`tick edits=${applied.edits}\n`);
  if (applied.unknownChildren.length > 0) {
    throw new Error(
      `unknown rollup children: ${applied.unknownChildren.join(', ')}`,
    );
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
