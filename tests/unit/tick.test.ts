// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { acKey } from '../../scripts/parse-ac';
import type {
  IdStatus,
  IssueSnapshot,
  IssueStore,
  TestCaseResult,
} from '../../scripts/tick';
import {
  applyPlans,
  compareStatusIsAncestor,
  decideCiJunitFetch,
  decideWaitStaging,
  DEVELOP_ACCEPTANCE_ARTIFACT,
  formatDryRun,
  gateExitCode,
  isUsableStagingDeployment,
  mergeResults,
  parseCheckboxes,
  parseJunit,
  parseStagingStatuses,
  parseTickShas,
  pickCiJunitFallback,
  pickSuccessfulCiRun,
  planIssues,
  reopenComment,
  requireAcceptanceCases,
  requireAcceptanceReport,
  shouldRunTick,
  shouldSkipStaleTick,
} from '../../scripts/tick';
import { JOURNEY_BOX } from '../acceptance/support/ac';
import { AC_ISSUE_BY_ID } from '../acceptance/support/ac-issue-map';
import { CLOSED_BOARD_SNAPSHOTS } from './fixtures/tick-closed-board-issues';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);
const script = path.join(repoRoot, 'scripts/tick.ts');
const workflow = path.join(repoRoot, '.github/workflows/tick.yml');
const fixtures = path.join(repoRoot, 'tests/unit/fixtures');
/** Placeholder GITHUB_REPOSITORY; production reads the workflow env. */
const TICK_REPO = 'example-org/example-repo';
const OUR_PREVIEW_URL = 'https://example-repo-abc123-example-org.vercel.app';
const OUR_DASHBOARD_URL =
  'https://vercel.com/example-org/example-repo/DEPLOYMENT_ID';
const FOREIGN_DASHBOARD_URL =
  'https://vercel.com/foreign-scope/example-repo/FOREIGN_DEPLOYMENT_ID';

const junit = (cases: readonly TestCaseResult[]): string => {
  const rows = cases.map((test) => {
    const inner = test.passed ? '' : '<failure message="x"/>';
    return `<testcase name="${test.title}">${inner}</testcase>`;
  });
  return `<testsuite>${rows.join('')}</testsuite>`;
};

const issue = (
  number: number,
  body: string,
  extra: Partial<IssueSnapshot> = {},
): IssueSnapshot => ({
  number,
  state: 'open',
  labels: ['fow-board'],
  body,
  isPullRequest: false,
  ...extra,
});

const scoped = (issue: number, id: string, rest: string): string =>
  `[AC:#${issue}/${id}] ${rest}`;

const statusesFrom = (
  acceptance: readonly TestCaseResult[],
  ci: readonly TestCaseResult[] = [],
): ReadonlyMap<string, IdStatus> =>
  mergeResults({
    acceptance: parseJunit(junit(acceptance)),
    ci: parseJunit(junit(ci)),
  }).statuses;

describe('[AC:I276-1] staging develop trigger', () => {
  const base = {
    eventName: 'push',
    sha: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    developHead: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    shaIsAncestorOfDevelop: true,
  };

  it('runs a develop push whose sha is an ancestor of develop', () => {
    const result = shouldRunTick(base);
    expect(result).toEqual({ run: true, reason: 'develop-head' });
    expect(gateExitCode(result)).toBe(0);
  });

  it('fails closed when the sha is not an ancestor of develop', () => {
    const result = shouldRunTick({
      ...base,
      shaIsAncestorOfDevelop: false,
    });
    expect(result).toEqual({ run: false, reason: 'not-on-develop' });
    expect(gateExitCode(result)).toBe(1);
  });

  it('fails closed when DEVELOP_HEAD is empty', () => {
    const empty = shouldRunTick({ ...base, developHead: undefined });
    expect(empty).toEqual({ run: false, reason: 'empty-develop-head' });
    expect(gateExitCode(empty)).toBe(1);
  });

  it('prints the sha from --gate on a develop push', () => {
    const head = spawnSync('git', ['rev-parse', 'HEAD'], {
      encoding: 'utf8',
      cwd: repoRoot,
    });
    expect(head.status).toBe(0);
    const sha = head.stdout.trim();
    const result = spawnSync(
      process.execPath,
      ['--experimental-strip-types', '--no-warnings', script, '--gate'],
      {
        encoding: 'utf8',
        cwd: repoRoot,
        env: {
          ...process.env,
          EVENT_NAME: 'push',
          TICK_SHA: sha,
          DEVELOP_HEAD: sha,
        },
      },
    );
    expect(result.status).toBe(0);
    expect(result.stdout).toContain(`tick sha=${sha} develop-head`);
  });

  it('gates a non-ancestor sha through git ancestry on --gate', () => {
    const head = spawnSync('git', ['rev-parse', 'HEAD'], {
      encoding: 'utf8',
      cwd: repoRoot,
    });
    expect(head.status).toBe(0);
    const sha = head.stdout.trim();
    expect(sha).toMatch(/^[0-9a-f]{40}$/);

    const ancestor = spawnSync(
      process.execPath,
      ['--experimental-strip-types', '--no-warnings', script, '--gate'],
      {
        encoding: 'utf8',
        cwd: repoRoot,
        env: {
          ...process.env,
          EVENT_NAME: 'push',
          TICK_SHA: sha,
          DEVELOP_HEAD: sha,
        },
      },
    );
    expect(ancestor.status).toBe(0);
    expect(ancestor.stdout).toContain(`tick sha=${sha} develop-head`);

    const feature = spawnSync(
      process.execPath,
      ['--experimental-strip-types', '--no-warnings', script, '--gate'],
      {
        encoding: 'utf8',
        cwd: repoRoot,
        env: {
          ...process.env,
          EVENT_NAME: 'push',
          TICK_SHA: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
          DEVELOP_HEAD: sha,
        },
      },
    );
    expect(feature.status).toBe(1);
    expect(feature.stdout).toContain('not-on-develop');
    expect(feature.stderr).toContain('refusing to tick from a feature branch');
  });
});

describe('[AC:I276-2] merge ci and acceptance JUnit', () => {
  it('ticks only from passing tests/acceptance results; ci may only untick', () => {
    const statuses = statusesFrom(
      [
        { title: scoped(1, 'G5', 'journey'), passed: true },
        { title: scoped(1, 'P1', 'only acceptance'), passed: true },
      ],
      [{ title: scoped(1, 'G5', 'unit'), passed: true }],
    );
    expect(statuses.get(acKey(1, 'G5'))).toBe('pass');
    expect(statuses.get(acKey(1, 'P1'))).toBe('pass');

    const mixed = statusesFrom(
      [{ title: scoped(1, 'G5', 'journey'), passed: false }],
      [{ title: scoped(1, 'G5', 'unit'), passed: true }],
    );
    expect(mixed.get(acKey(1, 'G5'))).toBe('fail');
    expect(mixed.has('MISSING')).toBe(false);

    const ciOnlyPass = statusesFrom(
      [],
      [{ title: scoped(1, 'G5', 'unit'), passed: true }],
    );
    expect(ciOnlyPass.has(acKey(1, 'G5'))).toBe(false);

    const ciVeto = statusesFrom(
      [{ title: scoped(1, 'G5', 'journey'), passed: true }],
      [{ title: scoped(1, 'G5', 'unit'), passed: false }],
    );
    expect(ciVeto.get(acKey(1, 'G5'))).toBe('fail');

    const quarantined = statusesFrom([
      { title: '[AC:#1/G5][quarantine #1] still runs', passed: true },
    ]);
    expect(quarantined.has(acKey(1, 'G5'))).toBe(false);

    const body = ['- [ ] G5 text', '- [ ] P1 text', '- [ ] Z9 never'].join(
      '\n',
    );
    const [plan] = planIssues([issue(1, body)], statuses);
    expect(plan?.nextBody).toContain('- [x] G5');
    expect(plan?.nextBody).toContain('- [x] P1');
    expect(plan?.nextBody).toContain('- [ ] Z9');
  });
});

describe('[AC:I276-3] untick failures and leave manual lines', () => {
  it('unticks a failed ID and does not change a manual line', () => {
    const body = [
      '- [x] G5 automated',
      '- [ ] I145-1 (manual: TL) evidence pack',
      '- [x] I145-5 (manual: CTO) secrets',
    ].join('\n');
    const statuses = statusesFrom([
      { title: scoped(1, 'G5', 'journey'), passed: false },
    ]);
    const [plan] = planIssues([issue(1, body)], statuses);
    expect(plan?.nextBody).toContain('- [ ] G5');
    expect(plan?.nextBody).toContain('- [ ] I145-1 (manual: TL) evidence pack');
    expect(plan?.nextBody).toContain('- [x] I145-5 (manual: CTO) secrets');
  });
});

describe('[AC:I276-4] rollup from listed children only', () => {
  it('ticks a rollup only when every listed child is ticked', () => {
    const body = [
      '- [ ] P1 leaf',
      '- [ ] P2 leaf',
      '- [ ] I145-8 (rollup: P1, P2) budget',
    ].join('\n');
    const complete = statusesFrom([
      { title: scoped(1, 'P1', 'a'), passed: true },
      { title: scoped(1, 'P2', 'b'), passed: true },
    ]);
    expect(planIssues([issue(1, body)], complete)[0]?.nextBody).toContain(
      '- [x] I145-8',
    );

    const partial = statusesFrom([
      { title: scoped(1, 'P1', 'a'), passed: true },
      { title: scoped(1, 'P2', 'b'), passed: false },
    ]);
    expect(planIssues([issue(1, body)], partial)[0]?.nextBody).toContain(
      '- [ ] I145-8',
    );
  });

  it('ticks a rollup from children on other fow-board issues', () => {
    const parent = issue(145, '- [ ] I145-8 (rollup: P1, P2) budget');
    const childIssue = issue(
      120,
      ['- [ ] P1 leaf', '- [ ] P2 leaf'].join('\n'),
    );
    const statuses = statusesFrom([
      { title: scoped(120, 'P1', 'a'), passed: true },
      { title: scoped(120, 'P2', 'b'), passed: true },
    ]);
    const plans = planIssues([parent, childIssue], statuses);
    const parentPlan = plans.find((plan) => plan.number === 145);
    expect(parentPlan?.nextBody).toContain('- [x] I145-8');
  });

  it('does not tick a rollup from a conflicted untested child', () => {
    const plans = planIssues(
      [
        issue(114, '- [x] S4 go'),
        issue(115, '- [ ] S4 go'),
        issue(200, '- [ ] R1 (rollup: S4) all'),
      ],
      new Map(),
    );
    expect(plans.find((plan) => plan.number === 200)?.nextBody).toContain(
      '- [ ] R1',
    );
    expect(plans.find((plan) => plan.number === 114)?.nextBody).toContain(
      '- [x] S4',
    );
    expect(plans.find((plan) => plan.number === 115)?.nextBody).toContain(
      '- [ ] S4',
    );
  });

  it('reports a rollup child that is not on any board issue', () => {
    const body = '- [ ] I145-8 (rollup: P1, UNKNOWN) budget';
    const statuses = statusesFrom([
      { title: scoped(1, 'P1', 'a'), passed: true },
    ]);
    const [plan] = planIssues([issue(1, `${body}\n- [ ] P1 leaf`)], statuses);
    expect(plan?.unknownChildren).toEqual(['UNKNOWN']);
    expect(plan?.nextBody).toContain('- [ ] I145-8');
  });
});

describe('[AC:I276-5] close completed issues and reopen with a comment', () => {
  it('closes when every box is ticked and reopens with failing IDs', async () => {
    const openBody = ['- [ ] G5 go', '- [x] I145-1 (manual: TL) pack'].join(
      '\n',
    );
    const pass = statusesFrom([
      { title: scoped(42, 'G5', 'journey'), passed: true },
    ]);
    const closePlan = planIssues([issue(42, openBody)], pass)[0];
    expect(closePlan?.nextState).toBe('closed');
    expect(closePlan?.comment).toBeUndefined();

    const closedFail = planIssues(
      [issue(42, '- [x] G5 go', { state: 'closed' })],
      statusesFrom([{ title: scoped(42, 'G5', 'journey'), passed: false }]),
    )[0];
    expect(closedFail?.nextState).toBe('open');
    expect(closedFail?.comment).toBe(reopenComment(['G5']));
    expect(closedFail?.failingIds).toEqual(['G5']);

    const comments: string[] = [];
    const store: IssueStore = {
      listFowBoardIssues: async () => [],
      updateIssue: async () => undefined,
      createComment: async (_number, body) => {
        comments.push(body);
      },
    };
    await applyPlans(store, closedFail ? [closedFail] : []);
    expect(comments).toEqual([reopenComment(['G5'])]);
  });
});

describe('[AC:I276-6] idempotent fow-board-only edits', () => {
  it('makes no plan edits on a second run and ignores other issues', async () => {
    const body = '- [x] G5 go';
    const statuses = statusesFrom([
      { title: scoped(1, 'G5', 'journey'), passed: true },
    ]);
    const first = planIssues(
      [issue(1, body, { state: 'closed' })],
      statuses,
    )[0];
    expect(first?.bodyChanged).toBe(false);
    expect(first?.stateChanged).toBe(false);
    expect(first?.comment).toBeUndefined();

    const again = planIssues(
      [issue(1, first?.nextBody ?? body, { state: 'closed' })],
      statuses,
    )[0];
    expect(again?.bodyChanged).toBe(false);
    expect(again?.stateChanged).toBe(false);

    const stray = issue(9, '- [ ] G5 go', { labels: ['bug'] });
    const pr = issue(8, '- [ ] G5 go', { isPullRequest: true });
    expect(planIssues([stray, pr], statuses)).toEqual([]);

    const edited = planIssues([issue(1, '- [ ] G5 go')], statuses)[0]?.nextBody;
    expect(edited).toBe('- [x] G5 go');

    const updates: unknown[] = [];
    const store: IssueStore = {
      listFowBoardIssues: async () => [],
      updateIssue: async (patch) => {
        updates.push(patch);
      },
      createComment: async () => undefined,
    };
    const second = planIssues(
      [issue(1, '- [x] G5 go', { state: 'closed' })],
      statuses,
    );
    const applied = await applyPlans(store, second);
    expect(applied.edits).toBe(0);
    expect(updates).toEqual([]);
  });
});

describe('[AC:I276-7] least privilege and comment contents', () => {
  it('grants issues write and contents read; extra reads are artifact and staging wait only', () => {
    const yaml = readFileSync(workflow, 'utf8');
    expect(yaml).toMatch(/permissions:\n {2}contents: read\n/);
    expect(yaml).toMatch(
      /permissions:\n {6}contents: read\n {6}issues: write\n {6}actions: read\n {6}deployments: read/,
    );
    expect(yaml).not.toMatch(/contents: write/);
    expect(yaml).not.toMatch(/pull-requests: write/);
    expect(yaml).not.toMatch(/secrets:/);
    expect(yaml).toMatch(/persist-credentials: false/);
    expect(yaml).toMatch(/fetch-depth: 0/);
    expect(yaml).toMatch(/ref: refs\/heads\/develop/);
    expect(yaml).toMatch(
      /git fetch --no-tags origin \+refs\/heads\/develop:refs\/remotes\/origin\/develop/,
    );
    expect(yaml).toMatch(/DEVELOP_HEAD=/);
    expect(yaml).toMatch(/if: github\.ref == 'refs\/heads\/develop'/);
    expect(yaml).not.toMatch(/\n {2}pull_request:/);
    expect(yaml).not.toMatch(/cf-future-of-work\.vercel\.app/);
    expect(yaml).toMatch(/STAGING_URL: \$\{{\s*vars\.STAGING_URL\s*}}/);
    expect(yaml).toMatch(/group: tick-develop/);
    expect(yaml).toMatch(/cancel-in-progress: false/);
    expect(yaml).toContain(`name: ${DEVELOP_ACCEPTANCE_ARTIFACT}`);
    expect(yaml).toMatch(/retention-days: 14/);
    expect(yaml).toMatch(
      /gh run list --workflow=CI --event push --branch develop/,
    );
    expect(yaml).toMatch(/acceptance suite is missing/);
    expect(yaml).toMatch(/--assert-acceptance test-results\/junit\.xml/);
    expect(yaml).not.toMatch(/<testsuites><\/testsuites>/);
    expect(yaml).toContain('acceptance report is missing or empty');
    expect(yaml).toContain('junit/acceptance/report.json');
    expect(yaml).toContain('secrets.PRIVY_TEST_TALENT_EMAIL');
    expect(yaml).toContain('scripts/mask-e2e-secrets.mjs');
    expect(yaml).toContain('scripts/ci/scrub-playwright-artifacts.mjs');
    expect(yaml).toMatch(
      /tick-failure-evidence-\$\{\{\s*github\.run_id\s*\}\}/,
    );
    expect(yaml).toContain('gitleaks_8.28.0_linux_x64.tar.gz');
    expect(yaml).toContain(
      'a65b5253807a68ac0cafa4414031fd740aeb55f54fb7e55f386acb52e6a840eb',
    );
    expect(yaml).toContain('sha256sum -c');
    expect(yaml).toContain('gitleaks config .gitleaks.toml is missing');
    expect(yaml).not.toContain('FEEPAYER_PRIVATE_KEY');
    expect(yaml).toContain('!test-results/**/.auth/**');
    expect(yaml).toContain('!test-results/**/storageState*');
    expect(yaml).toMatch(/retention-days: 7/);
    expect(yaml).toContain("steps.guard-evidence.outcome == 'success'");
    expect(yaml).toMatch(/^ {4}timeout-minutes: 20$/m);
    expect(yaml).toMatch(/timeout-minutes: 12/);
    expect(yaml).toMatch(/if: always\(\)/);
    expect(yaml).toContain('::warning::Tick run failed');
    expect(yaml).not.toContain('--check-auth-setup');
    expect(yaml).not.toContain('skip_tick');
    expect(yaml).toContain('actions/cache@');
    expect(yaml).toContain('pnpm store path');
    expect(yaml).toContain('~/.cache/ms-playwright');
    expect(yaml).toContain('pick_status');
    expect(yaml).toContain('no ci junit to fetch');
    expect(yaml).toContain("E2E_REQUIRE_AUTH: '1'");
    expect(yaml).toContain('--exclude-run');
    expect(yaml).toContain('ci-unit-report from sha=');
    expect(yaml).toContain('--json databaseId,status,conclusion,headSha');
  });

  it('comments only IDs, never secrets or report text', () => {
    const text = reopenComment(['G5', 'P1']);
    expect(text).toBe(
      'Tick: reopened because these boxes are unticked: G5, P1',
    );
    expect(text).not.toMatch(/token|secret|junit|@|http/i);
  });
});

describe('parseJunit', () => {
  it('does not swallow the next case after a self-closing testcase', () => {
    const xml = [
      '<testsuite>',
      '<testcase name="[AC:G5] first" />',
      '<testcase name="[AC:P1] second"><failure message="x"/></testcase>',
      '</testsuite>',
    ].join('');
    expect(parseJunit(xml)).toEqual([
      { title: '[AC:G5] first', passed: true },
      { title: '[AC:P1] second', passed: false },
    ]);
  });

  it('omits a deliberate skip written as <skipped/>', () => {
    expect(
      parseJunit(
        '<testsuite><testcase name="[AC:#1/G5] skip" classname="a"><skipped/></testcase></testsuite>',
      ),
    ).toEqual([]);
  });

  it('omits an interrupted test written as <skipped/>', () => {
    expect(
      parseJunit(
        '<testsuite><testcase name="[AC:#1/P1] interrupted" classname="b"><skipped/></testcase></testsuite>',
      ),
    ).toEqual([]);
  });

  it('omits a test that never ran written as <skipped/>', () => {
    expect(
      parseJunit(
        '<testsuite><testcase name="[AC:#1/S4] never ran" classname="c"><skipped/></testcase></testsuite>',
      ),
    ).toEqual([]);
  });

  it('keeps <failure> and <error> as failures', () => {
    expect(
      parseJunit(
        [
          '<testsuite>',
          '<testcase name="fail"><failure message="x"/></testcase>',
          '<testcase name="err"><error message="y"/></testcase>',
          '</testsuite>',
        ].join(''),
      ),
    ).toEqual([
      { title: 'fail', passed: false },
      { title: 'err', passed: false },
    ]);
  });
});

describe('skipped JUnit is no result', () => {
  it('treats a skip plus a pass for the same (issue, ID) as a pass', async () => {
    const xml = [
      '<testsuite>',
      '<testcase name="[AC:#1/G5] skipped path" classname="a"><skipped/></testcase>',
      '<testcase name="[AC:#1/G5] ran path" classname="a"/>',
      '</testsuite>',
    ].join('');
    const statuses = mergeResults({
      acceptance: parseJunit(xml),
      ci: [],
    }).statuses;
    expect(statuses.get(acKey(1, 'G5'))).toBe('pass');
    const [plan] = planIssues(
      [issue(1, '- [x] G5 go', { state: 'closed' })],
      statuses,
    );
    expect(plan?.nextBody).toContain('- [x] G5');
    expect(plan?.bodyChanged).toBe(false);
    expect(plan?.stateChanged).toBe(false);
    expect(plan?.comment).toBeUndefined();
    const store: IssueStore = {
      listFowBoardIssues: async () => [],
      updateIssue: async () => undefined,
      createComment: async () => undefined,
    };
    const applied = await applyPlans(store, plan ? [plan] : []);
    expect(applied.edits).toBe(0);
  });

  it('changes no boxes and reopens no issues when setup failed and dependents are skipped', async () => {
    const xml = [
      '<testsuites>',
      '<testsuite name="setup">',
      '<testcase name="authenticate as talent" classname="auth.setup.ts"><failure message="x"/></testcase>',
      '</testsuite>',
      '<testsuite name="chromium">',
      '<testcase name="[AC:#1/G5] journey" classname="j01"><skipped/></testcase>',
      '</testsuite>',
      '</testsuites>',
    ].join('');
    const statuses = mergeResults({
      acceptance: parseJunit(xml),
      ci: [],
    }).statuses;
    expect(statuses.size).toBe(0);
    const [plan] = planIssues(
      [issue(1, '- [x] G5 go', { state: 'closed' })],
      statuses,
    );
    expect(plan?.nextBody).toContain('- [x] G5');
    expect(plan?.nextState).toBe('closed');
    expect(plan?.bodyChanged).toBe(false);
    expect(plan?.stateChanged).toBe(false);
    expect(plan?.comment).toBeUndefined();
    const comments: string[] = [];
    const store: IssueStore = {
      listFowBoardIssues: async () => [],
      updateIssue: async () => undefined,
      createComment: async (_number, body) => {
        comments.push(body);
      },
    };
    const applied = await applyPlans(store, plan ? [plan] : []);
    expect(applied.edits).toBe(0);
    expect(comments).toEqual([]);
  });
});

describe('parseCheckboxes', () => {
  it('reads leaf, manual, and rollup lines', () => {
    const boxes = parseCheckboxes(
      [
        '- [x] G5 text',
        '- [ ] I145-1 (manual: TL) pack',
        '- [ ] I145-8 (rollup: P1, P2) budget',
      ].join('\n'),
    );
    expect(boxes).toEqual([
      { id: 'G5', checked: true, kind: 'leaf', children: [] },
      { id: 'I145-1', checked: false, kind: 'manual', children: [] },
      {
        id: 'I145-8',
        checked: false,
        kind: 'rollup',
        children: ['P1', 'P2'],
      },
    ]);
  });

  it('ignores plain checklist words and markdown-wrapped tokens', () => {
    expect(
      parseCheckboxes(
        [
          '- [x] Set up provider',
          '- [ ] Word of the day',
          '- [x] **H12**: migrations',
          '- [x] The five spec diagrams',
          '- [x] CI green.',
          '- [ ] Rate-limit store',
          '- [ ] G5 real',
        ].join('\n'),
      ),
    ).toEqual([{ id: 'G5', checked: false, kind: 'leaf', children: [] }]);
  });
});

describe('untested and empty-box issues', () => {
  it('keeps the current mark when an ID has no test result', () => {
    const body = ['- [x] G5 go', '- [ ] P1 go', '- [ ] Z9 never'].join('\n');
    const [plan] = planIssues(
      [issue(259, body)],
      statusesFrom([{ title: scoped(259, 'P1', 'a'), passed: true }]),
    );
    expect(plan?.nextBody).toContain('- [x] G5');
    expect(plan?.nextBody).toContain('- [x] P1');
    expect(plan?.nextBody).toContain('- [ ] Z9');
  });

  it('leaves a closed issue with no parsed boxes alone', () => {
    const body = ['- [x] Set up provider', '- [x] **H12**:'].join('\n');
    const [plan] = planIssues(
      [issue(131, body, { state: 'closed' })],
      statusesFrom([{ title: '[AC:G5] journey', passed: true }]),
    );
    expect(plan?.bodyChanged).toBe(false);
    expect(plan?.stateChanged).toBe(false);
    expect(plan?.nextState).toBe('closed');
    expect(plan?.comment).toBeUndefined();
    expect(plan?.nextBody).toBe(body);
  });

  it('does not reopen a closed issue whose ticked boxes have no matching tests', () => {
    const [plan] = planIssues(
      [issue(122, '- [x] I259-1 done', { state: 'closed' })],
      new Map(),
    );
    expect(plan?.bodyChanged).toBe(false);
    expect(plan?.stateChanged).toBe(false);
    expect(plan?.nextState).toBe('closed');
    expect(plan?.nextBody).toContain('- [x] I259-1 done');
  });

  it('does not copy an untested mark from one issue onto another', () => {
    const checked = issue(114, '- [x] S4 go');
    const unchecked = issue(115, '- [ ] S4 go');
    const statuses = statusesFrom([
      { title: scoped(242, 'G5', 'journey'), passed: true },
    ]);
    for (const board of [
      [checked, unchecked],
      [unchecked, checked],
    ]) {
      const plans = planIssues(board, statuses);
      const a = plans.find((plan) => plan.number === 114);
      const b = plans.find((plan) => plan.number === 115);
      expect(a?.nextBody).toContain('- [x] S4');
      expect(b?.nextBody).toContain('- [ ] S4');
      expect(a?.bodyChanged).toBe(false);
      expect(b?.bodyChanged).toBe(false);
    }
  });

  it('a result for #114/S4 does not tick or untick #115/S4', () => {
    const board = [issue(114, '- [x] S4 go'), issue(115, '- [ ] S4 go')];
    const pass114 = planIssues(
      board,
      statusesFrom([{ title: scoped(114, 'S4', 'spec'), passed: true }]),
    );
    expect(pass114.find((plan) => plan.number === 114)?.bodyChanged).toBe(
      false,
    );
    expect(pass114.find((plan) => plan.number === 115)?.bodyChanged).toBe(
      false,
    );
    expect(pass114.find((plan) => plan.number === 115)?.nextBody).toContain(
      '- [ ] S4',
    );

    const fail114 = planIssues(
      board,
      statusesFrom([{ title: scoped(114, 'S4', 'spec'), passed: false }]),
    );
    expect(fail114.find((plan) => plan.number === 114)?.nextBody).toContain(
      '- [ ] S4',
    );
    expect(fail114.find((plan) => plan.number === 115)?.nextBody).toContain(
      '- [ ] S4',
    );
    expect(fail114.find((plan) => plan.number === 115)?.bodyChanged).toBe(
      false,
    );
  });

  it('a result for #115/S4 ticks only #115', () => {
    const board = [issue(114, '- [x] S4 go'), issue(115, '- [ ] S4 go')];
    const pass115 = planIssues(
      board,
      statusesFrom([{ title: scoped(115, 'S4', 'spec'), passed: true }]),
    );
    expect(pass115.find((plan) => plan.number === 114)?.nextBody).toContain(
      '- [x] S4',
    );
    expect(pass115.find((plan) => plan.number === 114)?.bodyChanged).toBe(
      false,
    );
    expect(pass115.find((plan) => plan.number === 115)?.nextBody).toContain(
      '- [x] S4',
    );

    const fail115 = planIssues(
      board,
      statusesFrom([{ title: scoped(115, 'S4', 'spec'), passed: false }]),
    );
    expect(fail115.find((plan) => plan.number === 114)?.nextBody).toContain(
      '- [x] S4',
    );
    expect(fail115.find((plan) => plan.number === 114)?.bodyChanged).toBe(
      false,
    );
    expect(fail115.find((plan) => plan.number === 115)?.nextBody).toContain(
      '- [ ] S4',
    );
  });

  it('ignores bare [AC:S4] titles and never ticks from them', () => {
    const board = [
      issue(114, '- [x] S4 go\n- [ ] H1 home'),
      issue(115, '- [ ] S4 go\n- [ ] H4 other'),
    ];
    const merged = mergeResults({
      acceptance: [{ title: '[AC:S4] spec', passed: true }],
      ci: [],
    });
    expect(merged.unscoped).toEqual(['S4']);
    expect(merged.statuses.size).toBe(0);
    const plans = planIssues(board, merged.statuses);
    expect(plans.find((plan) => plan.number === 114)?.bodyChanged).toBe(false);
    expect(plans.find((plan) => plan.number === 115)?.bodyChanged).toBe(false);
    expect(JSON.parse(formatDryRun(plans, merged.unscoped))).toEqual({
      changes: [],
      unscoped: ['S4'],
      note: 'unscoped results, ignored',
    });
  });

  it('does not rewrite prose lines mixed with real AC boxes', () => {
    const body = [
      '- [ ] S6 rate limiting',
      '- [ ] Rate-limit store',
      '- [x] CI green.',
      '- [ ] Error tracking',
    ].join('\n');
    const [plan] = planIssues(
      [issue(140, body)],
      statusesFrom([{ title: scoped(140, 'S6', 'limit'), passed: true }]),
    );
    expect(plan?.nextBody).toContain('- [x] S6 rate limiting');
    expect(plan?.nextBody).toContain('- [ ] Rate-limit store');
    expect(plan?.nextBody).toContain('- [x] CI green.');
    expect(plan?.nextBody).toContain('- [ ] Error tracking');
  });
});

describe('requireAcceptanceCases', () => {
  it('rejects missing, empty, and truncated JUnit', () => {
    expect(() => requireAcceptanceCases([])).toThrow('missing');
    expect(() =>
      requireAcceptanceCases([
        '<?xml version="1.0"?><testsuites></testsuites>',
      ]),
    ).toThrow('no test cases');
    expect(() =>
      requireAcceptanceCases(['<testsuite><testcase name="[AC:G5] a">']),
    ).toThrow('truncated');
    expect(
      requireAcceptanceCases([
        '<testsuite><testcase name="[AC:G5] a"></testcase></testsuite>',
      ]),
    ).toEqual([{ title: '[AC:G5] a', passed: true }]);
  });

  it('rejects a missing, empty, or {} acceptance report', () => {
    expect(() => requireAcceptanceReport(undefined)).toThrow('missing');
    expect(() => requireAcceptanceReport('')).toThrow('empty');
    expect(() => requireAcceptanceReport('{}')).toThrow('empty');
    expect(() => requireAcceptanceReport('{')).toThrow('empty');
    expect(() =>
      requireAcceptanceReport('{"stats":{"expected":1}}'),
    ).not.toThrow();
  });
});

describe('first run against closed snapshot issues makes zero changes', () => {
  it('leaves board issues 131, 254, and 258 unchanged when acceptance IDs pass', async () => {
    const tickSha = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    const statuses = statusesFrom(
      ['G5', 'P1', 'S6', 'H11', 'H12', 'I259-1', 'I242-1', 'OFL-01a'].map(
        (id) => ({ title: `[AC:${id}] pass`, passed: true }),
      ),
    );
    for (const snapshot of CLOSED_BOARD_SNAPSHOTS) {
      expect(parseCheckboxes(snapshot.body)).toEqual([]);
    }
    const plans = planIssues(CLOSED_BOARD_SNAPSHOTS, statuses, tickSha);
    expect(plans).toHaveLength(3);
    for (const plan of plans) {
      expect(plan.bodyChanged).toBe(false);
      expect(plan.stateChanged).toBe(false);
      expect(plan.comment).toBeUndefined();
      expect(plan.nextState).toBe('closed');
    }
    expect(JSON.parse(formatDryRun(plans))).toEqual({
      changes: [],
      unscoped: [],
    });
    const writes: unknown[] = [];
    const store: IssueStore = {
      listFowBoardIssues: async () => CLOSED_BOARD_SNAPSHOTS,
      updateIssue: async (patch) => {
        writes.push(patch);
      },
      createComment: async (number, body) => {
        writes.push({ number, body });
      },
    };
    const applied = await applyPlans(store, plans);
    expect(applied.edits).toBe(0);
    expect(writes).toEqual([]);
  });
});

describe('dry-run prints planned changes', () => {
  it('prints JSON of plans that would edit', () => {
    const plans = planIssues(
      [issue(42, '- [ ] G5 go')],
      statusesFrom([{ title: scoped(42, 'G5', 'journey'), passed: true }]),
    );
    expect(JSON.parse(formatDryRun(plans))).toEqual({
      changes: [
        {
          number: 42,
          bodyChanged: true,
          stateChanged: true,
          comment: false,
          failingIds: [],
          unknownChildren: [],
        },
      ],
      unscoped: [],
    });
    expect(readFileSync(script, 'utf8')).toContain('--dry-run');
  });
});

describe('missing acceptance suite fails closed on the CLI', () => {
  it('exits non-zero before any issue write when JUnit is empty', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'tick-empty-'));
    try {
      writeFileSync(
        path.join(dir, 'acceptance.xml'),
        '<?xml version="1.0"?><testsuites></testsuites>\n',
      );
      writeFileSync(path.join(dir, 'report.json'), '{}\n');
      const result = spawnSync(
        process.execPath,
        [
          '--experimental-strip-types',
          '--no-warnings',
          script,
          '--acceptance-dir',
          dir,
          '--ci-dir',
          dir,
          '--repo',
          'owner/name',
          '--dry-run',
        ],
        {
          encoding: 'utf8',
          cwd: repoRoot,
          env: {
            ...process.env,
            TICK_SHA: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
            GITHUB_TOKEN: 'should-not-be-used',
          },
        },
      );
      expect(result.status).toBe(1);
      expect(result.stderr).toMatch(/acceptance junit/i);
      expect(result.stdout).not.toMatch(/tick edits=/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('stale tick runs', () => {
  const OLD = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
  const NEW = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
  const HEAD = 'cccccccccccccccccccccccccccccccccccccccc';
  const chain = [OLD, NEW, HEAD];
  const isAncestor = (commit: string, of: string): boolean => {
    const a = chain.indexOf(commit);
    const b = chain.indexOf(of);
    return a !== -1 && b !== -1 && a <= b;
  };

  const countingStore = (): IssueStore & { readonly writes: unknown[] } => {
    const writes: unknown[] = [];
    return {
      writes,
      listFowBoardIssues: async () => [],
      updateIssue: async (patch) => {
        writes.push(patch);
      },
      createComment: async (number, body) => {
        writes.push({ number, body });
      },
    };
  };

  it('a late older run makes no writes', async () => {
    const decision = shouldSkipStaleTick({
      tickSha: OLD,
      developHead: HEAD,
      recordedShas: [NEW],
      isAncestor,
    });
    expect(decision).toEqual({
      skip: true,
      reason: 'newer-sha-already-ticked',
    });
    const store = countingStore();
    const statuses = statusesFrom([
      { title: scoped(1, 'G5', 'journey'), passed: true },
    ]);
    const plans = decision.skip
      ? []
      : planIssues([issue(1, '- [ ] G5 go')], statuses, OLD);
    const applied = await applyPlans(store, plans);
    expect(applied.edits).toBe(0);
    expect(store.writes).toEqual([]);
  });

  it('the newest run writes and records its sha', async () => {
    const decision = shouldSkipStaleTick({
      tickSha: NEW,
      developHead: HEAD,
      recordedShas: [OLD],
      isAncestor,
    });
    expect(decision.skip).toBe(false);
    const store = countingStore();
    const statuses = statusesFrom([
      { title: scoped(1, 'G5', 'journey'), passed: true },
    ]);
    const plans = planIssues(
      [issue(1, `- [ ] G5 go\n\n<!-- tick-sha:${OLD} -->\n`)],
      statuses,
      NEW,
    );
    const applied = await applyPlans(store, plans);
    expect(applied.edits).toBe(1);
    expect(store.writes).toHaveLength(1);
    const body = (store.writes[0] as { readonly body: string }).body;
    expect(body).toContain('- [x] G5');
    expect(body).toContain(`<!-- tick-sha:${NEW} -->`);
    expect(body).not.toContain(`<!-- tick-sha:${OLD} -->`);
  });

  it('the same sha run twice is idempotent', async () => {
    const statuses = statusesFrom([
      { title: scoped(1, 'G5', 'journey'), passed: true },
    ]);
    const first = planIssues([issue(1, '- [ ] G5 go')], statuses, NEW);
    const stamped = first[0]?.nextBody ?? '';
    expect(stamped).toContain(`<!-- tick-sha:${NEW} -->`);
    const store = countingStore();
    await applyPlans(store, first);
    expect(store.writes).toHaveLength(1);

    const again = shouldSkipStaleTick({
      tickSha: NEW,
      developHead: HEAD,
      recordedShas: parseTickShas(stamped),
      isAncestor,
    });
    expect(again.skip).toBe(false);
    const second = planIssues(
      [issue(1, stamped, { state: 'closed' })],
      statuses,
      NEW,
    )[0];
    expect(second?.bodyChanged).toBe(false);
    expect(second?.stateChanged).toBe(false);
    const store2 = countingStore();
    const applied = await applyPlans(store2, second ? [second] : []);
    expect(applied.edits).toBe(0);
    expect(store2.writes).toEqual([]);
  });

  it('skips when the tick sha is not an ancestor of current develop', () => {
    expect(
      shouldSkipStaleTick({
        tickSha: NEW,
        developHead: OLD,
        recordedShas: [],
        isAncestor,
      }),
    ).toEqual({ skip: true, reason: 'tick-sha-not-on-develop' });
  });
});

describe('trusted tick inputs', () => {
  it('does not pick junit from a ci run whose conclusion is not success', () => {
    expect(
      pickSuccessfulCiRun([
        { databaseId: 1, status: 'completed', conclusion: 'failure' },
        { databaseId: 2, status: 'completed', conclusion: 'cancelled' },
        { databaseId: 3, status: 'in_progress', conclusion: undefined },
      ]),
    ).toBeUndefined();
    expect(
      pickSuccessfulCiRun([
        { databaseId: 9, status: 'completed', conclusion: 'success' },
      ]),
    ).toEqual({
      databaseId: 9,
      status: 'completed',
      conclusion: 'success',
    });

    expect(
      decideCiJunitFetch([
        { databaseId: 1, status: 'completed', conclusion: 'failure' },
      ]),
    ).toEqual({ action: 'none' });
    expect(
      decideCiJunitFetch([
        { databaseId: 3, status: 'in_progress', conclusion: undefined },
      ]),
    ).toEqual({ action: 'wait' });
    expect(decideCiJunitFetch([])).toEqual({ action: 'wait' });
    expect(
      decideCiJunitFetch([
        { databaseId: 9, status: 'completed', conclusion: 'success' },
      ]),
    ).toEqual({ action: 'use', databaseId: 9 });

    const failed = spawnSync(
      process.execPath,
      ['--experimental-strip-types', '--no-warnings', script, '--pick-ci-run'],
      {
        encoding: 'utf8',
        cwd: repoRoot,
        input: JSON.stringify([
          { databaseId: 1, status: 'completed', conclusion: 'failure' },
        ]),
      },
    );
    expect(failed.status).toBe(2);
    expect(failed.stderr).toContain('no ci junit to fetch');

    const waiting = spawnSync(
      process.execPath,
      ['--experimental-strip-types', '--no-warnings', script, '--pick-ci-run'],
      {
        encoding: 'utf8',
        cwd: repoRoot,
        input: JSON.stringify([
          { databaseId: 3, status: 'in_progress', conclusion: null },
        ]),
      },
    );
    expect(waiting.status).toBe(1);
    expect(waiting.stderr).toContain('no successful ci run');

    const ok = spawnSync(
      process.execPath,
      ['--experimental-strip-types', '--no-warnings', script, '--pick-ci-run'],
      {
        encoding: 'utf8',
        cwd: repoRoot,
        input: JSON.stringify([
          { databaseId: 42, status: 'completed', conclusion: 'success' },
        ]),
      },
    );
    expect(ok.status).toBe(0);
    expect(ok.stdout.trim()).toBe('42');
  });

  it('falls back to the newest successful develop ci run that is not the sha run', () => {
    const docsOnlySha = '8b8c56839e9f19eb6318aebb8121306f6ff7fb88';
    const failedSha = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    const withReportSha = '1b83fd9fa04b6aa74080f4e01833806b678078c5';
    const developRuns = [
      {
        databaseId: 48973368167,
        status: 'completed',
        conclusion: 'success',
        headSha: docsOnlySha,
      },
      {
        databaseId: 2,
        status: 'completed',
        conclusion: 'failure',
        headSha: failedSha,
      },
      {
        databaseId: 48970519302,
        status: 'completed',
        conclusion: 'success',
        headSha: withReportSha,
      },
    ] as const;

    expect(pickCiJunitFallback(developRuns, [48973368167])).toEqual({
      databaseId: 48970519302,
      status: 'completed',
      conclusion: 'success',
      headSha: withReportSha,
    });
    expect(
      pickCiJunitFallback(developRuns, [48973368167, 48970519302]),
    ).toBeUndefined();
    expect(pickCiJunitFallback(developRuns, [])).toEqual(developRuns[0]);

    const fallback = spawnSync(
      process.execPath,
      [
        '--experimental-strip-types',
        '--no-warnings',
        script,
        '--pick-ci-run',
        '--exclude-run',
        '48973368167',
      ],
      {
        encoding: 'utf8',
        cwd: repoRoot,
        input: JSON.stringify(developRuns),
      },
    );
    expect(fallback.status).toBe(0);
    expect(fallback.stdout.trim()).toBe(`48970519302 ${withReportSha}`);

    const exhausted = spawnSync(
      process.execPath,
      [
        '--experimental-strip-types',
        '--no-warnings',
        script,
        '--pick-ci-run',
        '--exclude-run',
        '48973368167,48970519302',
      ],
      {
        encoding: 'utf8',
        cwd: repoRoot,
        input: JSON.stringify(developRuns),
      },
    );
    expect(exhausted.status).toBe(2);
    expect(exhausted.stderr).toContain('no ci junit to fetch');
  });

  it('rejects a non-ancestor sha before checkout and checks out develop', () => {
    expect(compareStatusIsAncestor('identical')).toBe(true);
    expect(compareStatusIsAncestor('behind')).toBe(true);
    expect(compareStatusIsAncestor('ahead')).toBe(false);
    expect(compareStatusIsAncestor('diverged')).toBe(false);

    const yaml = readFileSync(workflow, 'utf8');
    const ancestryAt = yaml.indexOf('name: Ancestry');
    const checkoutAt = yaml.indexOf('uses: actions/checkout@');
    expect(ancestryAt).toBeGreaterThan(0);
    expect(checkoutAt).toBeGreaterThan(ancestryAt);
    expect(yaml).toMatch(/compare\/develop\.\.\.\$\{TICK_SHA\}/);
    expect(yaml).toMatch(/case "\$status" in\n {12}identical\|behind\)/);
    expect(yaml.indexOf('uses: actions/checkout@')).toBe(checkoutAt);
    expect(yaml).toMatch(/ref: refs\/heads\/develop/);
    expect(yaml).not.toMatch(/github\.event\.deployment\.sha/);
    expect(yaml).not.toMatch(/inputs\.sha/);
  });

  it('runs tick.ts from the develop checkout', () => {
    const yaml = readFileSync(workflow, 'utf8');
    const checkoutAt = yaml.indexOf('ref: refs/heads/develop');
    const scriptAt = yaml.indexOf('scripts/tick.ts --gate');
    expect(checkoutAt).toBeGreaterThan(0);
    expect(scriptAt).toBeGreaterThan(checkoutAt);
    expect(yaml).toMatch(/on:\n {2}push:\n {4}branches:\n {6}- develop/);
    expect(yaml).not.toMatch(/deployment_status/);
    expect(yaml).not.toMatch(/workflow_dispatch/);
    expect(yaml).not.toMatch(/workflow_run/);
    expect(yaml).toMatch(/--acceptance-dir/);
    expect(yaml).toMatch(/--ci-dir/);
  });

  it('accepts only a successful develop staging deployment', () => {
    const commit = '014685b0f2c6c48d502bd7d665051916a95d443b';
    expect(
      isUsableStagingDeployment(
        {
          ref: 'develop',
          statuses: [
            { state: 'success', targetUrl: OUR_PREVIEW_URL, description: '' },
          ],
        },
        commit,
        TICK_REPO,
      ),
    ).toBe(true);
    expect(
      isUsableStagingDeployment(
        {
          ref: 'develop',
          statuses: [
            { state: 'failure', targetUrl: OUR_PREVIEW_URL, description: '' },
          ],
        },
        commit,
        TICK_REPO,
      ),
    ).toBe(false);
    expect(
      isUsableStagingDeployment(
        {
          ref: 'main',
          statuses: [
            { state: 'success', targetUrl: OUR_PREVIEW_URL, description: '' },
          ],
        },
        commit,
        TICK_REPO,
      ),
    ).toBe(false);
    expect(readFileSync(script, 'utf8')).toContain('statuses?per_page=10');
    expect(readFileSync(script, 'utf8')).toContain('GITHUB_REPOSITORY');
  });

  it("accepts this repo's Vercel success from a real commit-status shape", () => {
    const commit = '014685b0f2c6c48d502bd7d665051916a95d443b';
    const raw = JSON.parse(
      readFileSync(
        path.join(fixtures, 'tick-vercel-commit-statuses-our-success.json'),
        'utf8',
      ),
    ) as unknown;
    expect(
      isUsableStagingDeployment(
        { ref: 'develop', statuses: parseStagingStatuses(raw) },
        commit,
        TICK_REPO,
      ),
    ).toBe(true);
  });

  it('ignores a stray Vercel scope failure from a real commit-status shape', () => {
    const commit = '014685b0f2c6c48d502bd7d665051916a95d443b';
    const raw = JSON.parse(
      readFileSync(
        path.join(fixtures, 'tick-vercel-commit-statuses-foreign-failure.json'),
        'utf8',
      ),
    ) as unknown;
    expect(
      isUsableStagingDeployment(
        { ref: 'develop', statuses: parseStagingStatuses(raw) },
        commit,
        TICK_REPO,
      ),
    ).toBe(false);
  });

  it('treats our success as ready when a later foreign status fails', () => {
    const commit = '014685b0f2c6c48d502bd7d665051916a95d443b';
    expect(
      isUsableStagingDeployment(
        {
          ref: 'develop',
          statuses: [
            {
              state: 'failure',
              targetUrl: FOREIGN_DASHBOARD_URL,
              description: '',
            },
            {
              state: 'success',
              targetUrl: OUR_DASHBOARD_URL,
              description: '',
            },
          ],
        },
        commit,
        TICK_REPO,
      ),
    ).toBe(true);
  });

  it('is not ready when the only success is from a foreign Vercel scope', () => {
    const commit = '014685b0f2c6c48d502bd7d665051916a95d443b';
    expect(
      isUsableStagingDeployment(
        {
          ref: 'develop',
          statuses: [
            {
              state: 'success',
              targetUrl: FOREIGN_DASHBOARD_URL,
              description: '',
            },
          ],
        },
        commit,
        TICK_REPO,
      ),
    ).toBe(false);
  });

  it('is not ready when our scope only reports failure', () => {
    const commit = '014685b0f2c6c48d502bd7d665051916a95d443b';
    expect(
      isUsableStagingDeployment(
        {
          ref: 'develop',
          statuses: [
            {
              state: 'failure',
              targetUrl: OUR_DASHBOARD_URL,
              description: '',
            },
          ],
        },
        commit,
        TICK_REPO,
      ),
    ).toBe(false);
  });

  it('accepts a Vercel SHA deployment ref that equals the evaluated commit', () => {
    const commit = '014685b0f2c6c48d502bd7d665051916a95d443b';
    const otherSha = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    const vercelShaRefDeployment = {
      id: 0,
      node_id: 'PLACEHOLDER_NODE',
      sha: commit,
      ref: commit,
      task: 'deploy',
      payload: {},
      original_environment: 'Preview',
      environment: 'Preview',
      description: null,
      creator: {
        login: 'placeholder-bot',
        id: 0,
        node_id: 'PLACEHOLDER_USER',
        type: 'Bot',
        site_admin: false,
      },
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
      url: 'PLACEHOLDER_URL',
      statuses_url: 'PLACEHOLDER_STATUSES_URL',
      repository_url: 'PLACEHOLDER_REPO_URL',
      transient_environment: false,
      production_environment: false,
    } as const;

    expect(
      isUsableStagingDeployment(
        {
          ref: vercelShaRefDeployment.ref,
          statuses: [
            { state: 'success', targetUrl: OUR_PREVIEW_URL, description: '' },
          ],
        },
        commit,
        TICK_REPO,
      ),
    ).toBe(true);
    expect(
      isUsableStagingDeployment(
        {
          ref: 'develop',
          statuses: [
            { state: 'success', targetUrl: OUR_PREVIEW_URL, description: '' },
          ],
        },
        commit,
        TICK_REPO,
      ),
    ).toBe(true);
    expect(
      isUsableStagingDeployment(
        {
          ref: otherSha,
          statuses: [
            { state: 'success', targetUrl: OUR_PREVIEW_URL, description: '' },
          ],
        },
        commit,
        TICK_REPO,
      ),
    ).toBe(false);
  });

  it('bails --wait-staging on the sanitised canceled deployment-status shape', () => {
    const commit = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    const raw = JSON.parse(
      readFileSync(
        path.join(fixtures, 'tick-vercel-deployment-statuses-canceled.json'),
        'utf8',
      ),
    ) as {
      readonly deployment: { readonly ref: string };
      readonly statuses: unknown;
    };
    expect(raw.deployment.ref).toBe(commit);
    const statuses = parseStagingStatuses(raw.statuses);
    expect(
      statuses.some((status) => /canceled/i.test(status.description)),
    ).toBe(true);
    expect(
      decideWaitStaging({
        sha: commit,
        developHead: commit,
        repo: TICK_REPO,
        candidates: [{ ref: raw.deployment.ref, statuses }],
      }),
    ).toEqual({ action: 'bail', reason: 'canceled' });
    expect(
      decideWaitStaging({
        sha: commit,
        developHead: commit,
        repo: TICK_REPO,
        candidates: [{ ref: 'develop', statuses }],
      }),
    ).toEqual({ action: 'bail', reason: 'canceled' });
  });

  it('does not treat a foreign-scope failure as a canceled or error exit', () => {
    const commit = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    expect(
      decideWaitStaging({
        sha: commit,
        developHead: commit,
        repo: TICK_REPO,
        candidates: [
          {
            ref: 'develop',
            statuses: [
              {
                state: 'failure',
                targetUrl: FOREIGN_DASHBOARD_URL,
                description: 'Deployment has failed',
              },
              {
                state: 'pending',
                targetUrl: OUR_DASHBOARD_URL,
                description: 'Vercel is deploying your app',
              },
            ],
          },
        ],
      }),
    ).toEqual({ action: 'wait' });
  });

  it('bails --wait-staging when our Vercel deployment is error', () => {
    const commit = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    expect(
      decideWaitStaging({
        sha: commit,
        developHead: commit,
        repo: TICK_REPO,
        candidates: [
          {
            ref: commit,
            statuses: [
              {
                state: 'error',
                targetUrl: OUR_PREVIEW_URL,
                description: 'Deployment has failed',
              },
            ],
          },
        ],
      }),
    ).toEqual({ action: 'bail', reason: 'error' });
    expect(
      decideWaitStaging({
        sha: commit,
        developHead: commit,
        repo: TICK_REPO,
        candidates: [
          {
            ref: 'develop',
            statuses: [
              {
                state: 'failure',
                targetUrl: OUR_DASHBOARD_URL,
                description: 'Deployment has failed',
              },
            ],
          },
        ],
      }),
    ).toEqual({ action: 'bail', reason: 'error' });
  });

  it('bails --wait-staging when develop has moved past TICK_SHA', () => {
    const tickSha = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    const developHead = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
    expect(
      decideWaitStaging({
        sha: tickSha,
        developHead,
        repo: TICK_REPO,
        candidates: [
          {
            ref: 'develop',
            statuses: [
              {
                state: 'pending',
                targetUrl: OUR_PREVIEW_URL,
                description: 'Vercel is deploying your app',
              },
            ],
          },
        ],
      }),
    ).toEqual({ action: 'bail', reason: 'develop-moved' });
  });

  it('prefers our success over a later canceled description on another status', () => {
    const commit = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    expect(
      decideWaitStaging({
        sha: commit,
        developHead: commit,
        repo: TICK_REPO,
        candidates: [
          {
            ref: 'develop',
            statuses: [
              {
                state: 'success',
                targetUrl: OUR_DASHBOARD_URL,
                description: 'Deployment has completed',
              },
              {
                state: 'inactive',
                targetUrl: OUR_PREVIEW_URL,
                description: 'Canceled from the Vercel Dashboard',
              },
            ],
          },
        ],
      }),
    ).toEqual({ action: 'ready' });
  });
});

describe('playwright tick config', () => {
  it('uses an auth setup project, 1 worker, and the Tick timeouts', () => {
    const config = readFileSync(
      path.join(repoRoot, 'playwright.config.ts'),
      'utf8',
    );
    expect(config).toMatch(/actionTimeout:\s*10_000/);
    expect(config).toMatch(/navigationTimeout:\s*30_000/);
    expect(config).toMatch(/globalTimeout:\s*9 \* 60 \* 1000/);
    expect(config).toContain('Raise to 3 only after 5 stable Tick runs');
    expect(config).toMatch(/workers:\s*1/);
    expect(config).toMatch(/mode:\s*'retain-on-failure'/);
    expect(config).toMatch(/screenshots:\s*false/);
    expect(config).toMatch(/screenshot:\s*'only-on-failure'/);
    expect(config).not.toMatch(/maxFailures/);
    expect(config).toMatch(/name:\s*'setup'/);
    expect(config).toMatch(/dependencies:\s*\['setup'\]/);
    expect(config).toMatch(/testMatch:\s*\/auth\\.setup\\.ts\//);
    expect(
      readFileSync(path.join(repoRoot, 'tests/auth.setup.ts'), 'utf8'),
    ).toContain('contextFor');
  });
});

const AC_CALL_RE = /\bac\(([^)]*)\)/g;
const JOURNEY_CALL_RE = /\bjourney\(\s*(\d+)([^)]*)\)/g;
const STR_RE = /['"]([^'"]+)['"]/g;
const SCOPED_AC_ARG_RE = /^#([1-9]\d*)\/(.+)$/;

const walkSpecFiles = (dir: string, out: string[]): void => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) walkSpecFiles(abs, out);
    else if (entry.name.endsWith('.spec.ts')) out.push(abs);
  }
};

type SpecAcArg = {
  readonly issue: number | undefined;
  readonly id: string;
};

const specAcArg = (raw: string): SpecAcArg => {
  const scoped = SCOPED_AC_ARG_RE.exec(raw);
  if (scoped !== null) {
    const issueRaw = scoped[1];
    const id = scoped[2];
    if (issueRaw !== undefined && id !== undefined) {
      return { issue: Number(issueRaw), id };
    }
  }
  return { issue: AC_ISSUE_BY_ID[raw], id: raw };
};

const specAcArgs = (): readonly SpecAcArg[] => {
  const files: string[] = [];
  walkSpecFiles(path.join(repoRoot, 'tests/acceptance/specs'), files);
  const args: SpecAcArg[] = [];
  const seen = new Set<string>();
  const push = (raw: string): void => {
    const arg = specAcArg(raw);
    const key = `${arg.issue ?? 'unmapped'}/${arg.id}`;
    if (seen.has(key)) return;
    seen.add(key);
    args.push(arg);
  };
  for (const abs of files) {
    const text = readFileSync(abs, 'utf8');
    for (const match of text.matchAll(AC_CALL_RE)) {
      const inner = match[1] ?? '';
      for (const str of inner.matchAll(STR_RE)) {
        const id = str[1];
        if (id !== undefined) push(id);
      }
    }
    for (const match of text.matchAll(JOURNEY_CALL_RE)) {
      const n = Number(match[1]);
      const box = JOURNEY_BOX[n as keyof typeof JOURNEY_BOX];
      if (box !== undefined) push(`#242/${box}`);
      const inner = match[2] ?? '';
      for (const str of inner.matchAll(STR_RE)) {
        const extra = str[1];
        if (extra !== undefined) push(extra);
      }
    }
    for (const match of text.matchAll(
      /['"](#[1-9]\d*\/[A-Za-z][A-Za-z0-9]*(?:-[A-Za-z0-9]+)*)['"]/g,
    )) {
      const raw = match[1];
      if (raw !== undefined) push(raw);
    }
  }
  return args;
};

describe('first-run dry-run against the live board snapshot', () => {
  it('ticks only uniquely mapped spec IDs and closes completed issues', () => {
    const raw = JSON.parse(
      readFileSync(
        path.join(repoRoot, 'tests/unit/fixtures/tick-board-snapshot.json'),
        'utf8',
      ),
    ) as readonly {
      readonly number: number;
      readonly state: 'open' | 'closed';
      readonly body: string;
    }[];
    const board = raw.map(
      (row): IssueSnapshot => ({
        number: row.number,
        state: row.state,
        labels: ['fow-board'],
        body: row.body,
        isPullRequest: false,
      }),
    );
    const unmapped: string[] = [];
    const statuses = new Map<string, IdStatus>();
    for (const arg of specAcArgs()) {
      if (arg.issue === undefined) {
        unmapped.push(arg.id);
        continue;
      }
      statuses.set(acKey(arg.issue, arg.id), 'pass');
    }
    expect(unmapped.sort()).toEqual([]);
    const plans = planIssues(board, statuses);
    const ticks = plans
      .filter((plan) => plan.bodyChanged)
      .map((plan) => plan.number)
      .sort((a, b) => a - b);
    const closes = plans
      .filter((plan) => plan.stateChanged && plan.nextState === 'closed')
      .map((plan) => plan.number)
      .sort((a, b) => a - b);
    expect(ticks).toEqual([
      106, 108, 109, 114, 115, 120, 121, 122, 124, 125, 126, 127, 128, 134, 135,
      136, 140, 215, 236, 241, 242, 255, 256, 263, 274,
    ]);
    expect(closes).toEqual([121, 128, 274]);
    const dry = JSON.parse(formatDryRun(plans)) as {
      readonly changes: readonly { readonly number: number }[];
      readonly unscoped: readonly string[];
    };
    expect(dry.changes).toHaveLength(25);
    expect(dry.unscoped).toEqual([]);
  });
});
