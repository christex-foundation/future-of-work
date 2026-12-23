// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..',
);
const script = path.join(repoRoot, 'scripts/ci/pr-gates.mjs');
const SHA = '1111111111111111111111111111111111111111';
const REVALIDATE =
  'Re-validate: an allowed account removes the label and adds it again at the current head.';
const PROCESS_BODY = 'Part of #278\n\nOverlaps:\nnone, checked: unit fixture\n';

const FIXTURE = `gates:
  - paths:
      - src/sldtp/auth/**
      - src/pages/api/**
    labels:
      - security-cleared
  - paths:
      - tests/acceptance/**
    labels:
      - qa-approved
  - paths:
      - .github/workflows/**
      - LICENSE
    labels:
      - cto-approved
  - paths:
      - package.json
      - pnpm-lock.yaml
    labels:
      - deps-approved
actors:
  security-cleared:
    - se-bot
  qa-approved:
    - qa-bot
  cto-approved:
    - cto-bot
  deps-approved:
    - tl-bot
`;

interface CliResult {
  readonly status: number;
  readonly stdout: string;
  readonly stderr: string;
}

const timeline = (events: readonly unknown[]): string => JSON.stringify(events);

const labeledAt = (
  label: string,
  actor: string,
  sha: string,
  committedAt = '2026-01-01T00:00:00Z',
  labeledAtTime = '2026-01-01T00:00:01Z',
): unknown[] => [
  { event: 'committed', sha, author: { date: committedAt } },
  {
    event: 'labeled',
    created_at: labeledAtTime,
    label: { name: label },
    actor: { login: actor },
  },
];

const runCli = (
  args: readonly string[],
  env: Readonly<Record<string, string>>,
  cwd: string | undefined = undefined,
  config: string = FIXTURE,
): CliResult => {
  const dir = mkdtempSync(path.join(tmpdir(), 'pr-gates-'));
  const configPath = path.join(dir, 'gates.yml');
  writeFileSync(configPath, config);
  const result = spawnSync(
    process.execPath,
    [script, ...args, '--config', configPath],
    {
      encoding: 'utf8',
      cwd,
      env: { ...process.env, PROCESS_OPEN_PRS: '[]', ...env },
    },
  );
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
};

const runRepo = (env: Readonly<Record<string, string>>): CliResult => {
  const result = spawnSync(
    process.execPath,
    [script, '--config', path.join(repoRoot, '.github/gates.yml')],
    {
      encoding: 'utf8',
      env: { ...process.env, PROCESS_OPEN_PRS: '[]', ...env },
    },
  );
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
};

const git = (cwd: string, args: readonly string[]): string => {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8' });
  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || args.join(' '));
  }
  return result.stdout.trim();
};

const writeRel = (cwd: string, rel: string, body: string): void => {
  const filePath = path.join(cwd, rel);
  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(filePath, body);
};

const initRepo = (): string => {
  const cwd = mkdtempSync(path.join(tmpdir(), 'gates-git-'));
  git(cwd, ['init', '-b', 'develop']);
  git(cwd, ['config', 'user.email', 'gates@test.invalid']);
  git(cwd, ['config', 'user.name', 'gates']);
  git(cwd, ['config', 'commit.gpgsign', 'false']);
  writeRel(cwd, 'README.md', 'base\n');
  writeRel(cwd, 'src/sldtp/auth/a.ts', 'v1\n');
  git(cwd, ['add', '.']);
  git(cwd, ['commit', '-m', 'base']);
  return cwd;
};

const cloneOrigin = (): { readonly origin: string; readonly cwd: string } => {
  const origin = initRepo();
  const cwd = path.join(
    mkdtempSync(path.join(tmpdir(), 'gates-clone-')),
    'work',
  );
  const cloned = spawnSync('git', ['clone', origin, cwd], { encoding: 'utf8' });
  if (cloned.status !== 0) {
    throw new Error(cloned.stderr || cloned.stdout || 'clone');
  }
  git(cwd, ['config', 'user.email', 'gates@test.invalid']);
  git(cwd, ['config', 'user.name', 'gates']);
  git(cwd, ['config', 'commit.gpgsign', 'false']);
  return { origin, cwd };
};

const releaseEnv = (
  cwd: string,
  labels: string,
  extra: Readonly<Record<string, string>> = {},
): Readonly<Record<string, string>> => {
  const head = git(cwd, ['rev-parse', 'HEAD']);
  return {
    CHANGED_FILES: 'src/features/auth/session.ts\n',
    PR_LABELS: labels,
    PR_BODY: 'Part of #278',
    BASE_REF: 'main',
    HEAD_REF: 'release/1.2.0',
    HEAD_SHA: head,
    ...extra,
  };
};

const bindEnv = (
  cwd: string,
  env: Readonly<Record<string, string>>,
): CliResult => runCli(['--repo', cwd], env, cwd);

const seedBaseGates = (cwd: string): void => {
  writeRel(cwd, '.github/gates.yml', FIXTURE);
  mkdirSync(path.join(cwd, 'scripts/ci'), { recursive: true });
  copyFileSync(script, path.join(cwd, 'scripts/ci/pr-gates.mjs'));
  git(cwd, ['add', '.']);
  git(cwd, ['commit', '-m', 'base gates']);
};

const evalFromBase = (
  cwd: string,
  base: string,
  head: string,
  env: Readonly<Record<string, string>>,
): CliResult => {
  const scriptShow = spawnSync(
    'git',
    ['show', `${base}:scripts/ci/pr-gates.mjs`],
    { cwd, encoding: 'utf8' },
  );
  const configShow = spawnSync('git', ['show', `${base}:.github/gates.yml`], {
    cwd,
    encoding: 'utf8',
  });
  if (scriptShow.status !== 0 || configShow.status !== 0) {
    return { status: 1, stdout: '', stderr: 'gates not yet on base\n' };
  }
  const dir = mkdtempSync(path.join(tmpdir(), 'gates-base-'));
  const scriptPath = path.join(dir, 'pr-gates.mjs');
  const configPath = path.join(dir, 'gates.yml');
  writeFileSync(scriptPath, scriptShow.stdout);
  writeFileSync(configPath, configShow.stdout);
  const names = git(cwd, [
    'diff',
    '--name-only',
    '--no-renames',
    '-z',
    `${base}...${head}`,
  ]);
  const result = spawnSync(
    process.execPath,
    [scriptPath, '--config', configPath, '--repo', cwd],
    {
      encoding: 'utf8',
      cwd,
      input: names,
      env: { ...process.env, PROCESS_OPEN_PRS: '[]', ...env },
    },
  );
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
};

describe('pr-gates', () => {
  it('[AC:I278-3] fails when a security path has no security-cleared', () => {
    const result = runCli([], {
      CHANGED_FILES: 'src/sldtp/auth/session.ts\n',
      PR_LABELS: '',
      PR_BODY: 'Part of #278',
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toBe(
      'missing label security-cleared (paths: src/sldtp/auth/session.ts)\n',
    );
  });

  it('[AC:I278-3] passes when a security path has security-cleared from an allowlisted actor', () => {
    const result = runCli([], {
      CHANGED_FILES: 'src/sldtp/auth/a/b.ts\n',
      PR_BODY: 'Part of #278',
      PR_LABELS: 'security-cleared',
      HEAD_SHA: SHA,
      PR_TIMELINE: timeline(labeledAt('security-cleared', 'se-bot', SHA)),
    });
    expect(result.status).toBe(0);
  });

  it('[AC:I278-3] fails when tests/acceptance has no qa-approved', () => {
    const result = runCli([], {
      CHANGED_FILES: 'tests/acceptance/login.spec.ts\n',
      PR_LABELS: '',
      PR_BODY: 'Part of #278',
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toBe(
      'missing label qa-approved (paths: tests/acceptance/login.spec.ts)\n',
    );
  });

  it('[AC:I278-3] passes when tests/acceptance has qa-approved', () => {
    const result = runCli([], {
      CHANGED_FILES: 'tests/acceptance/login.spec.ts\n',
      PR_LABELS: 'qa-approved',
      PR_BODY: 'Part of #278',
      HEAD_SHA: SHA,
      PR_TIMELINE: timeline(labeledAt('qa-approved', 'qa-bot', SHA)),
    });
    expect(result.status).toBe(0);
  });

  it('[AC:I278-3] counts a qa-approved label applied by davxdo on a QA-gated path', () => {
    const result = runRepo({
      CHANGED_FILES: 'tests/acceptance/login.spec.ts\n',
      PR_LABELS: 'qa-approved,security-cleared',
      PR_BODY: 'Part of #278',
      BASE_REF: 'main',
      HEAD_SHA: SHA,
      PR_TIMELINE: timeline([
        ...labeledAt('qa-approved', 'davxdo', SHA),
        {
          event: 'labeled',
          created_at: '2026-01-01T00:00:02Z',
          label: { name: 'security-cleared' },
          actor: { login: 'davxdo' },
        },
      ]),
    });
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
  });

  it('[AC:I278-3] release → main ancestor of origin/develop needs cto-approved and security-cleared', () => {
    const { origin, cwd } = cloneOrigin();
    git(cwd, ['checkout', '-b', 'release/1.2.0']);
    writeRel(origin, 'README.md', 'develop ahead\n');
    git(origin, ['add', '.']);
    git(origin, ['commit', '-m', 'develop ahead']);
    const missing = runCli([], releaseEnv(cwd, ''), cwd);
    const securityOnly = runCli(
      [],
      releaseEnv(cwd, 'security-cleared', {
        PR_TIMELINE: timeline(
          labeledAt(
            'security-cleared',
            'se-bot',
            git(cwd, ['rev-parse', 'HEAD']),
          ),
        ),
      }),
      cwd,
    );
    const cto = runCli(
      [],
      releaseEnv(cwd, 'cto-approved', {
        PR_TIMELINE: timeline(
          labeledAt('cto-approved', 'cto-bot', git(cwd, ['rev-parse', 'HEAD'])),
        ),
      }),
      cwd,
    );
    expect(missing.status).toBe(1);
    expect(missing.stderr).toBe(
      'missing label cto-approved (paths: release to main)\n',
    );
    expect(securityOnly.status).toBe(1);
    expect(securityOnly.stderr).toBe(
      'missing label cto-approved (paths: release to main)\n',
    );
    expect(cto.status).toBe(0);
  });

  it('[AC:I278-3] release → main fails when HEAD is not an ancestor of origin/develop', () => {
    const { cwd } = cloneOrigin();
    git(cwd, ['checkout', '-b', 'release/1.2.0']);
    writeRel(cwd, 'README.md', 'release only\n');
    git(cwd, ['add', '.']);
    git(cwd, ['commit', '-m', 'release unique']);
    const result = runCli(
      [],
      releaseEnv(cwd, 'cto-approved', {
        PR_TIMELINE: timeline(
          labeledAt('cto-approved', 'cto-bot', git(cwd, ['rev-parse', 'HEAD'])),
        ),
      }),
      cwd,
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toBe(
      'release ancestry: HEAD is not an ancestor of origin/develop\n',
    );
  });

  it('[AC:I278-3] release → main fails closed when fetch or ancestry check errors', () => {
    const cwd = initRepo();
    git(cwd, ['checkout', '-b', 'release/1.2.0']);
    const fetchFail = runCli([], releaseEnv(cwd, 'cto-approved'), cwd);
    const { cwd: withOrigin } = cloneOrigin();
    git(withOrigin, ['checkout', '-b', 'release/1.2.0']);
    const checkFail = runCli(
      [],
      {
        ...releaseEnv(withOrigin, 'cto-approved'),
        HEAD_SHA: 'not-a-commit',
      },
      withOrigin,
    );
    expect(fetchFail.status).toBe(1);
    expect(fetchFail.stderr).toBe(
      'release ancestry: fetch origin/develop failed\n',
    );
    expect(checkFail.status).toBe(1);
    expect(checkFail.stderr).toBe('release ancestry: check failed\n');
  });

  it('[AC:I278-3] hotfix → main still applies path gates', () => {
    const result = runCli([], {
      CHANGED_FILES: 'src/sldtp/auth/session.ts\n',
      PR_LABELS: '',
      PR_BODY: 'Part of #278',
      BASE_REF: 'main',
      HEAD_REF: 'hotfix/session',
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toBe(
      'missing label security-cleared (paths: src/sldtp/auth/session.ts)\n',
    );
  });

  it('[AC:I278-3] any other head into main keeps the normal path gates', () => {
    const result = runCli([], {
      CHANGED_FILES: 'src/sldtp/auth/session.ts\n',
      PR_LABELS: '',
      PR_BODY: 'Part of #278',
      BASE_REF: 'main',
      HEAD_REF: 'cursor/gates-check-b0a9',
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toBe(
      'missing label security-cleared (paths: src/sldtp/auth/session.ts)\n',
    );
  });

  it('[AC:I278-3] fails a PR that adds .github/workflows/fake.yml without cto-approved', () => {
    const result = runRepo({
      CHANGED_FILES: '.github/workflows/fake.yml\n',
      PR_LABELS: 'security-cleared',
      PR_BODY: PROCESS_BODY,
      BASE_REF: 'main',
      HEAD_SHA: SHA,
      PR_TIMELINE: timeline(labeledAt('security-cleared', 'davxdo', SHA)),
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toBe(
      'missing label cto-approved (paths: .github/workflows/fake.yml)\n',
    );
  });

  it('[AC:I278-3] fails workflows without cto-approved; deps-approved does not count', () => {
    const missing = runCli([], {
      CHANGED_FILES: '.github/workflows/gates.yml\n',
      PR_LABELS: '',
      PR_BODY: PROCESS_BODY,
    });
    const depsOnly = runCli([], {
      CHANGED_FILES: '.github/workflows/gates.yml\n',
      PR_LABELS: 'deps-approved',
      PR_BODY: PROCESS_BODY,
      HEAD_SHA: SHA,
      PR_TIMELINE: timeline(labeledAt('deps-approved', 'tl-bot', SHA)),
    });
    const cto = runCli([], {
      CHANGED_FILES: '.github/workflows/gates.yml\nLICENSE\n',
      PR_LABELS: 'cto-approved',
      PR_BODY: PROCESS_BODY,
      HEAD_SHA: SHA,
      PR_TIMELINE: timeline(labeledAt('cto-approved', 'cto-bot', SHA)),
    });
    expect(missing.stderr).toBe(
      'missing label cto-approved (paths: .github/workflows/gates.yml)\n',
    );
    expect(depsOnly.status).toBe(1);
    expect(cto.status).toBe(0);
  });

  it('repo gates: develop auth needs no cto-approved or security-cleared', () => {
    const result = runRepo({
      CHANGED_FILES: 'src/features/auth/session.ts\n',
      PR_LABELS: '',
      PR_BODY: 'Part of #278',
      BASE_REF: 'develop',
    });
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
  });

  it('repo gates: develop workflows need no cto-approved or security-cleared', () => {
    const result = runRepo({
      CHANGED_FILES: '.github/workflows/ci.yml\n',
      PR_LABELS: '',
      PR_BODY: PROCESS_BODY,
      BASE_REF: 'develop',
    });
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
  });

  it('repo gates: develop never requires security-cleared, cto-approved, or qa-approved', () => {
    for (const file of ['.github/CODEOWNERS', 'scripts/ci/gates.mjs']) {
      const result = runRepo({
        CHANGED_FILES: `${file}\n`,
        PR_LABELS: '',
        PR_BODY: PROCESS_BODY,
        BASE_REF: 'develop',
      });
      expect(result.status).toBe(0);
      expect(result.stderr).toBe('');
    }
    const playwright = runRepo({
      CHANGED_FILES: 'playwright.config.ts\n',
      PR_LABELS: '',
      PR_BODY: 'Part of #278',
      BASE_REF: 'develop',
    });
    expect(playwright.status).toBe(0);
    expect(playwright.stderr).toBe('');
    const acceptance = runRepo({
      CHANGED_FILES: 'tests/acceptance/login.spec.ts\n',
      PR_LABELS: '',
      PR_BODY: 'Part of #278',
      BASE_REF: 'develop',
    });
    expect(acceptance.status).toBe(0);
    expect(acceptance.stderr).toBe('');
  });

  it('repo gates: develop does not require cto-approved or qa-approved on gated paths', () => {
    const files = [
      'src/sldtp/auth/session.ts',
      'src/features/auth/session.ts',
      'src/features/sponsor-dashboard/utils/paymentRecord.ts',
      'prisma/schema.prisma',
      '.github/workflows/ci.yml',
      'tests/acceptance/login.spec.ts',
      'src/lib/server/public-routes.ts',
    ];
    for (const file of files) {
      const result = runRepo({
        CHANGED_FILES: `${file}\n`,
        PR_LABELS: '',
        PR_BODY: file.startsWith('.github/') ? PROCESS_BODY : 'Part of #278',
        BASE_REF: 'develop',
      });
      expect({ file, status: result.status, stderr: result.stderr }).toEqual({
        file,
        status: 0,
        stderr: '',
      });
    }
  });

  it('repo gates: a release/x.y fix PR needs no security-cleared', () => {
    const result = runRepo({
      CHANGED_FILES: '.github/workflows/ci.yml\nplaywright.config.ts\n',
      PR_LABELS: '',
      PR_BODY: PROCESS_BODY,
      BASE_REF: 'release/1.2.0',
      HEAD_REF: 'cursor/release-fix',
    });
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
  });

  it('repo gates: package.json stays deps-approved only', () => {
    const result = runRepo({
      CHANGED_FILES: 'package.json\n',
      PR_LABELS: 'deps-approved',
      PR_BODY: 'Part of #278',
      BASE_REF: 'develop',
      HEAD_SHA: SHA,
      PR_TIMELINE: timeline(labeledAt('deps-approved', 'davxdo', SHA)),
    });
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
  });

  it('repo gates: release into main fails without security-cleared and passes with it', () => {
    const { origin, cwd } = cloneOrigin();
    git(cwd, ['checkout', '-b', 'release/1.2.0']);
    writeRel(origin, 'README.md', 'develop ahead\n');
    git(origin, ['add', '.']);
    git(origin, ['commit', '-m', 'develop ahead']);
    const head = git(cwd, ['rev-parse', 'HEAD']);
    const env = {
      CHANGED_FILES: 'src/features/auth/session.ts\n',
      PR_BODY: 'Part of #278',
      BASE_REF: 'main',
      HEAD_REF: 'release/1.2.0',
      HEAD_SHA: head,
    };
    const missing = spawnSync(
      process.execPath,
      [
        script,
        '--config',
        path.join(repoRoot, '.github/gates.yml'),
        '--repo',
        cwd,
      ],
      {
        encoding: 'utf8',
        cwd,
        env: {
          ...process.env,
          ...env,
          PR_LABELS: 'cto-approved',
          PR_TIMELINE: timeline(labeledAt('cto-approved', 'davxdo', head)),
        },
      },
    );
    const both = spawnSync(
      process.execPath,
      [
        script,
        '--config',
        path.join(repoRoot, '.github/gates.yml'),
        '--repo',
        cwd,
      ],
      {
        encoding: 'utf8',
        cwd,
        env: {
          ...process.env,
          ...env,
          PR_LABELS: 'cto-approved,security-cleared',
          PR_TIMELINE: timeline([
            ...labeledAt('cto-approved', 'davxdo', head),
            {
              event: 'labeled',
              created_at: '2026-01-01T00:00:02Z',
              label: { name: 'security-cleared' },
              actor: { login: 'davxdo' },
            },
          ]),
        },
      },
    );
    expect(missing.status).toBe(1);
    expect(missing.stderr).toContain('missing label security-cleared');
    expect(both.status).toBe(0);
  });

  it('repo gates: main still requires cto-approved, qa-approved, and security-cleared', () => {
    const auth = runRepo({
      CHANGED_FILES: 'src/features/auth/session.ts\n',
      PR_LABELS: 'security-cleared',
      PR_BODY: 'Part of #278',
      BASE_REF: 'main',
      HEAD_SHA: SHA,
      PR_TIMELINE: timeline(labeledAt('security-cleared', 'davxdo', SHA)),
    });
    expect(auth.status).toBe(1);
    expect(auth.stderr).toBe(
      'missing label cto-approved (paths: src/features/auth/session.ts)\n',
    );
    const qa = runRepo({
      CHANGED_FILES: 'tests/acceptance/login.spec.ts\n',
      PR_LABELS: 'security-cleared',
      PR_BODY: 'Part of #278',
      BASE_REF: 'main',
      HEAD_SHA: SHA,
      PR_TIMELINE: timeline(labeledAt('security-cleared', 'davxdo', SHA)),
    });
    expect(qa.status).toBe(1);
    expect(qa.stderr).toBe(
      'missing label qa-approved (paths: tests/acceptance/login.spec.ts)\n',
    );
    const workflows = runRepo({
      CHANGED_FILES: '.github/workflows/ci.yml\n',
      PR_LABELS: 'security-cleared',
      PR_BODY: PROCESS_BODY,
      BASE_REF: 'main',
      HEAD_SHA: SHA,
      PR_TIMELINE: timeline(labeledAt('security-cleared', 'davxdo', SHA)),
    });
    expect(workflows.status).toBe(1);
    expect(workflows.stderr).toBe(
      'missing label cto-approved (paths: .github/workflows/ci.yml)\n',
    );
    const security = runRepo({
      CHANGED_FILES: 'README.md\n',
      PR_LABELS: '',
      PR_BODY: 'Part of #278',
      BASE_REF: 'main',
    });
    expect(security.status).toBe(1);
    expect(security.stderr).toBe(
      'missing label security-cleared (paths: README.md)\n',
    );
  });

  it('repo gates: master requires cto-approved and qa-approved, not security-cleared', () => {
    const auth = runRepo({
      CHANGED_FILES: 'src/features/auth/session.ts\n',
      PR_LABELS: '',
      PR_BODY: 'Part of #278',
      BASE_REF: 'master',
    });
    expect(auth.status).toBe(1);
    expect(auth.stderr).toBe(
      'missing label cto-approved (paths: src/features/auth/session.ts)\n',
    );
    const qa = runRepo({
      CHANGED_FILES: 'tests/acceptance/login.spec.ts\n',
      PR_LABELS: '',
      PR_BODY: 'Part of #278',
      BASE_REF: 'master',
    });
    expect(qa.status).toBe(1);
    expect(qa.stderr).toBe(
      'missing label qa-approved (paths: tests/acceptance/login.spec.ts)\n',
    );
  });

  it('repo gates: hotfix into main fails without security-cleared and passes with it', () => {
    const missing = runRepo({
      CHANGED_FILES: 'src/features/auth/session.ts\n',
      PR_LABELS: 'cto-approved',
      PR_BODY: 'Part of #278',
      BASE_REF: 'main',
      HEAD_REF: 'hotfix/session',
      HEAD_SHA: SHA,
      PR_TIMELINE: timeline(labeledAt('cto-approved', 'davxdo', SHA)),
    });
    const both = runRepo({
      CHANGED_FILES: 'src/features/auth/session.ts\n',
      PR_LABELS: 'cto-approved,security-cleared',
      PR_BODY: 'Part of #278',
      BASE_REF: 'main',
      HEAD_REF: 'hotfix/session',
      HEAD_SHA: SHA,
      PR_TIMELINE: timeline([
        ...labeledAt('cto-approved', 'davxdo', SHA),
        {
          event: 'labeled',
          created_at: '2026-01-01T00:00:02Z',
          label: { name: 'security-cleared' },
          actor: { login: 'davxdo' },
        },
      ]),
    });
    expect(missing.status).toBe(1);
    expect(missing.stderr).toContain('missing label security-cleared');
    expect(both.status).toBe(0);
  });

  it('invalid empty bases list fails closed', () => {
    const result = runCli(
      [],
      {
        CHANGED_FILES: 'README.md\n',
        PR_LABELS: '',
        PR_BODY: 'Part of #278',
      },
      undefined,
      `gates:
  - bases:
    paths:
      - README.md
    labels:
      - cto-approved
actors:
  cto-approved:
    - cto-bot
`,
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toBe('gates.yml: empty bases\n');
  });

  it('invalid require key fails closed', () => {
    const result = runCli(
      [],
      {
        CHANGED_FILES: 'README.md\n',
        PR_LABELS: '',
        PR_BODY: 'Part of #278',
      },
      undefined,
      `gates:
  - paths:
      - README.md
    labels:
      - cto-approved
    require: all
actors:
  cto-approved:
    - cto-bot
`,
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toBe('gates.yml: unexpected line: require: all\n');
  });

  it('[AC:I278-3] fails package.json without deps-approved; cto-approved does not count', () => {
    const missing = runCli([], {
      CHANGED_FILES: 'package.json\npnpm-lock.yaml\n',
      PR_LABELS: '',
      PR_BODY: 'Part of #278',
    });
    const ctoOnly = runCli([], {
      CHANGED_FILES: 'package.json\n',
      PR_LABELS: 'cto-approved',
      PR_BODY: 'Part of #278',
      HEAD_SHA: SHA,
      PR_TIMELINE: timeline(labeledAt('cto-approved', 'cto-bot', SHA)),
    });
    const deps = runCli([], {
      CHANGED_FILES: 'package.json\n',
      PR_LABELS: 'deps-approved',
      PR_BODY: 'Part of #278',
      HEAD_SHA: SHA,
      PR_TIMELINE: timeline(labeledAt('deps-approved', 'tl-bot', SHA)),
    });
    expect(missing.stderr).toBe(
      'missing label deps-approved (paths: package.json, pnpm-lock.yaml)\n',
    );
    expect(ctoOnly.status).toBe(1);
    expect(deps.status).toBe(0);
  });

  it('[AC:I278-3] does not count a label from an actor who is not allowlisted', () => {
    const result = runCli([], {
      CHANGED_FILES: 'src/sldtp/auth/session.ts\n',
      PR_LABELS: 'security-cleared',
      PR_BODY: 'Part of #278',
      HEAD_SHA: SHA,
      PR_TIMELINE: timeline(labeledAt('security-cleared', 'random-user', SHA)),
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('actor random-user is not allowlisted');
    expect(result.stderr).toContain(REVALIDATE);
  });

  it('[AC:I278-4] fails when the body has no Part of #N', () => {
    const result = runCli([], {
      CHANGED_FILES: 'README.md\n',
      PR_LABELS: '',
      PR_BODY: 'Why\n\nWhat changed',
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toBe('missing Part of #N\n');
  });

  it('[AC:I278-4] fails when the body uses a closing keyword', () => {
    const result = runCli([], {
      CHANGED_FILES: 'README.md\n',
      PR_LABELS: '',
      PR_BODY: 'Part of #278\n\nCloses #278',
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toBe('closing keyword Closes #278\n');
  });

  it('[AC:I278-4] passes when the body has Part of #N and no closing keyword', () => {
    const result = runCli([], {
      CHANGED_FILES: 'README.md\n',
      PR_LABELS: '',
      PR_BODY: 'Part of #278\n\n## Why',
    });
    expect(result.status).toBe(0);
  });

  it('does not require labels when no gated path matches', () => {
    const result = runCli([], {
      CHANGED_FILES: 'docs/architecture/deployment.md\n',
      PR_LABELS: '',
      PR_BODY: 'Part of #1',
    });
    expect(result.status).toBe(0);
  });

  it('does not require security-cleared for src/lib/server on develop', () => {
    const result = runRepo({
      CHANGED_FILES: 'src/lib/server/api-error.ts\n',
      PR_LABELS: '',
      PR_BODY: 'Part of #278',
      BASE_REF: 'develop',
    });
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
  });

  it('** matches a path that contains a newline', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'pr-gates-'));
    const configPath = path.join(dir, 'gates.yml');
    writeFileSync(
      configPath,
      `gates:
  - paths:
      - "**"
    labels:
      - cto-approved
actors:
  cto-approved:
    - cto-bot
`,
    );
    const env = { ...process.env };
    delete env.CHANGED_FILES;
    const result = spawnSync(
      process.execPath,
      [script, '--config', configPath],
      {
        encoding: 'utf8',
        input: 'foo\nbar.yml\0',
        env: {
          ...env,
          PR_LABELS: '',
          PR_BODY: 'Part of #278',
          BASE_REF: 'develop',
        },
      },
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('missing label cto-approved');
  });

  it('repo gates: develop public-routes.ts needs no cto-approved', () => {
    const result = runRepo({
      CHANGED_FILES: 'src/lib/server/public-routes.ts\n',
      PR_LABELS: '',
      PR_BODY: 'Part of #278',
      BASE_REF: 'develop',
    });
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
  });

  it('repo gates: main public-routes.ts needs cto-approved', () => {
    const missing = runRepo({
      CHANGED_FILES: 'src/lib/server/public-routes.ts\n',
      PR_LABELS: 'security-cleared',
      PR_BODY: 'Part of #278',
      BASE_REF: 'main',
      HEAD_SHA: SHA,
      PR_TIMELINE: timeline(labeledAt('security-cleared', 'davxdo', SHA)),
    });
    const labeled = runRepo({
      CHANGED_FILES: 'src/lib/server/public-routes.ts\n',
      PR_LABELS: 'cto-approved,security-cleared',
      PR_BODY: 'Part of #278',
      BASE_REF: 'main',
      HEAD_SHA: SHA,
      PR_TIMELINE: timeline([
        ...labeledAt('cto-approved', 'davxdo', SHA),
        {
          event: 'labeled',
          created_at: '2026-01-01T00:00:02Z',
          label: { name: 'security-cleared' },
          actor: { login: 'davxdo' },
        },
      ]),
    });
    expect(missing.status).toBe(1);
    expect(missing.stderr).toBe(
      'missing label cto-approved (paths: src/lib/server/public-routes.ts)\n',
    );
    expect(labeled.status).toBe(0);
    expect(labeled.stderr).toBe('');
  });
});

describe('commit-tied labels', () => {
  it('[AC:I278-3] rename-out still requires security-cleared', () => {
    const cwd = initRepo();
    git(cwd, ['checkout', '-b', 'pr']);
    mkdirSync(path.join(cwd, 'docs'), { recursive: true });
    git(cwd, ['mv', 'src/sldtp/auth/a.ts', 'docs/moved.ts']);
    git(cwd, ['commit', '-m', 'rename-out']);
    const renamed = git(cwd, [
      'diff',
      '--name-only',
      '--no-renames',
      'develop',
      'HEAD',
    ]).split('\n');
    expect(renamed).toContain('src/sldtp/auth/a.ts');
    expect(renamed).toContain('docs/moved.ts');
    const withRenames = git(cwd, [
      'diff',
      '--name-only',
      'develop',
      'HEAD',
    ]).split('\n');
    expect(withRenames).toEqual(['docs/moved.ts']);
    const result = runCli([], {
      CHANGED_FILES: `${renamed.join('\n')}\n`,
      PR_LABELS: '',
      PR_BODY: 'Part of #278',
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      'missing label security-cleared (paths: src/sldtp/auth/a.ts)',
    );
  });

  it('[AC:I278-3] keeps the label after a clean develop merge', () => {
    const cwd = initRepo();
    git(cwd, ['checkout', '-b', 'pr']);
    writeRel(cwd, 'src/sldtp/auth/a.ts', 'v2\n');
    git(cwd, ['add', '.']);
    git(cwd, ['commit', '-m', 'pr gated']);
    const before = git(cwd, ['rev-parse', 'HEAD']);
    git(cwd, ['checkout', 'develop']);
    writeRel(cwd, 'README.md', 'develop\n');
    git(cwd, ['add', '.']);
    git(cwd, ['commit', '-m', 'develop ungated']);
    const base = git(cwd, ['rev-parse', 'HEAD']);
    git(cwd, ['checkout', 'pr']);
    git(cwd, ['merge', 'develop', '-m', 'merge develop']);
    const after = git(cwd, ['rev-parse', 'HEAD']);
    const result = bindEnv(cwd, {
      CHANGED_FILES: 'src/sldtp/auth/a.ts\n',
      PR_LABELS: 'security-cleared',
      PR_BODY: 'Part of #278',
      BASE_SHA: base,
      HEAD_SHA: after,
      PR_TIMELINE: timeline(
        labeledAt(
          'security-cleared',
          'se-bot',
          before,
          '2026-01-01T00:00:00Z',
          '2026-01-01T00:00:01Z',
        ),
      ),
    });
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
  });

  it('[AC:I278-3] does not count the label after an evil merge that edits a gated file', () => {
    const cwd = initRepo();
    git(cwd, ['checkout', '-b', 'pr']);
    writeRel(cwd, 'src/sldtp/auth/a.ts', 'v2\n');
    git(cwd, ['add', '.']);
    git(cwd, ['commit', '-m', 'pr gated']);
    const before = git(cwd, ['rev-parse', 'HEAD']);
    git(cwd, ['checkout', 'develop']);
    writeRel(cwd, 'README.md', 'develop\n');
    git(cwd, ['add', '.']);
    git(cwd, ['commit', '-m', 'develop ungated']);
    const base = git(cwd, ['rev-parse', 'HEAD']);
    git(cwd, ['checkout', 'pr']);
    git(cwd, ['merge', '--no-commit', 'develop']);
    writeRel(cwd, 'src/sldtp/auth/a.ts', 'evil\n');
    git(cwd, ['add', 'src/sldtp/auth/a.ts']);
    git(cwd, ['commit', '-m', 'evil merge']);
    const after = git(cwd, ['rev-parse', 'HEAD']);
    const result = bindEnv(cwd, {
      CHANGED_FILES: 'src/sldtp/auth/a.ts\nREADME.md\n',
      PR_LABELS: 'security-cleared',
      PR_BODY: 'Part of #278',
      BASE_SHA: base,
      HEAD_SHA: after,
      PR_TIMELINE: timeline([
        ...labeledAt(
          'security-cleared',
          'se-bot',
          before,
          '2026-01-01T00:00:00Z',
          '2026-01-01T00:00:01Z',
        ),
        {
          event: 'committed',
          sha: after,
          author: { date: '2026-01-01T00:00:02Z' },
        },
      ]),
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`given at ${before}`);
    expect(result.stderr).toContain('gated patch changed');
    expect(result.stderr).toContain(REVALIDATE);
  });

  it('does not count the label after an indentation-only change to gated YAML', () => {
    const cwd = initRepo();
    const base = git(cwd, ['rev-parse', 'HEAD']);
    git(cwd, ['checkout', '-b', 'pr']);
    writeRel(
      cwd,
      '.github/workflows/gated.yml',
      'jobs:\n  ci:\n    name: ci\n',
    );
    git(cwd, ['add', '.']);
    git(cwd, ['commit', '-m', 'gated yaml']);
    const before = git(cwd, ['rev-parse', 'HEAD']);
    writeRel(
      cwd,
      '.github/workflows/gated.yml',
      'jobs:\n   ci:\n    name: ci\n',
    );
    git(cwd, ['add', '.']);
    git(cwd, ['commit', '-m', 'indent only']);
    const after = git(cwd, ['rev-parse', 'HEAD']);
    const result = bindEnv(cwd, {
      CHANGED_FILES: '.github/workflows/gated.yml\n',
      PR_LABELS: 'cto-approved',
      PR_BODY: PROCESS_BODY,
      BASE_SHA: base,
      HEAD_SHA: after,
      PR_TIMELINE: timeline([
        ...labeledAt(
          'cto-approved',
          'cto-bot',
          before,
          '2026-01-01T00:00:00Z',
          '2026-01-01T00:00:01Z',
        ),
        {
          event: 'committed',
          sha: after,
          author: { date: '2026-01-01T00:00:02Z' },
        },
      ]),
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`given at ${before}`);
    expect(result.stderr).toContain('gated patch changed');
    expect(result.stderr).toContain(REVALIDATE);
  });

  it('[AC:I278-3] does not count the label after conflict resolution edits a gated file', () => {
    const cwd = initRepo();
    git(cwd, ['checkout', '-b', 'pr']);
    writeRel(cwd, 'src/sldtp/auth/a.ts', 'v2\n');
    git(cwd, ['add', '.']);
    git(cwd, ['commit', '-m', 'pr gated']);
    const before = git(cwd, ['rev-parse', 'HEAD']);
    git(cwd, ['checkout', 'develop']);
    writeRel(cwd, 'src/sldtp/auth/a.ts', 'v3\n');
    git(cwd, ['add', '.']);
    git(cwd, ['commit', '-m', 'develop gated']);
    const base = git(cwd, ['rev-parse', 'HEAD']);
    git(cwd, ['checkout', 'pr']);
    const merge = spawnSync('git', ['merge', 'develop', '-m', 'merge'], {
      cwd,
      encoding: 'utf8',
    });
    expect(merge.status).not.toBe(0);
    writeRel(cwd, 'src/sldtp/auth/a.ts', 'resolved\n');
    git(cwd, ['add', 'src/sldtp/auth/a.ts']);
    git(cwd, ['commit', '-m', 'resolve']);
    const after = git(cwd, ['rev-parse', 'HEAD']);
    const result = bindEnv(cwd, {
      CHANGED_FILES: 'src/sldtp/auth/a.ts\n',
      PR_LABELS: 'security-cleared',
      PR_BODY: 'Part of #278',
      BASE_SHA: base,
      HEAD_SHA: after,
      PR_TIMELINE: timeline([
        ...labeledAt(
          'security-cleared',
          'se-bot',
          before,
          '2026-01-01T00:00:00Z',
          '2026-01-01T00:00:01Z',
        ),
        {
          event: 'committed',
          sha: after,
          author: { date: '2026-01-01T00:00:02Z' },
        },
      ]),
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`given at ${before}`);
    expect(result.stderr).toContain('gated patch changed');
    expect(result.stderr).toContain(REVALIDATE);
  });

  it('[AC:I278-3] does not count the label after a force-push that changes the gated patch', () => {
    const cwd = initRepo();
    git(cwd, ['checkout', '-b', 'pr']);
    writeRel(cwd, 'src/sldtp/auth/a.ts', 'v2\n');
    git(cwd, ['add', '.']);
    git(cwd, ['commit', '-m', 'pr gated']);
    const before = git(cwd, ['rev-parse', 'HEAD']);
    const base = git(cwd, ['rev-parse', 'develop']);
    writeRel(cwd, 'src/sldtp/auth/a.ts', 'v3\n');
    git(cwd, ['add', '.']);
    git(cwd, ['commit', '-m', 'rewrite']);
    const after = git(cwd, ['rev-parse', 'HEAD']);
    const result = bindEnv(cwd, {
      CHANGED_FILES: 'src/sldtp/auth/a.ts\n',
      PR_LABELS: 'security-cleared',
      PR_BODY: 'Part of #278',
      BASE_SHA: base,
      HEAD_SHA: after,
      PR_TIMELINE: timeline([
        ...labeledAt(
          'security-cleared',
          'se-bot',
          before,
          '2026-01-01T00:00:00Z',
          '2026-01-01T00:00:01Z',
        ),
        {
          event: 'head_ref_force_pushed',
          created_at: '2026-01-01T00:00:02Z',
          commit_id: after,
        },
      ]),
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`given at ${before}`);
    expect(result.stderr).toContain('gated patch changed');
    expect(result.stderr).toContain(REVALIDATE);
  });

  it('[AC:I278-3] counts a label that is removed and re-added after a gated change', () => {
    const cwd = initRepo();
    git(cwd, ['checkout', '-b', 'pr']);
    writeRel(cwd, 'src/sldtp/auth/a.ts', 'v2\n');
    git(cwd, ['add', '.']);
    git(cwd, ['commit', '-m', 'first gated']);
    const first = git(cwd, ['rev-parse', 'HEAD']);
    const base = git(cwd, ['rev-parse', 'develop']);
    writeRel(cwd, 'src/sldtp/auth/a.ts', 'v3\n');
    git(cwd, ['add', '.']);
    git(cwd, ['commit', '-m', 'second gated']);
    const second = git(cwd, ['rev-parse', 'HEAD']);
    const result = bindEnv(cwd, {
      CHANGED_FILES: 'src/sldtp/auth/a.ts\n',
      PR_LABELS: 'security-cleared',
      PR_BODY: 'Part of #278',
      BASE_SHA: base,
      HEAD_SHA: second,
      PR_TIMELINE: timeline([
        {
          event: 'committed',
          sha: first,
          author: { date: '2026-01-01T00:00:00Z' },
        },
        {
          event: 'labeled',
          created_at: '2026-01-01T00:00:01Z',
          label: { name: 'security-cleared' },
          actor: { login: 'se-bot' },
        },
        {
          event: 'committed',
          sha: second,
          author: { date: '2026-01-01T00:00:02Z' },
        },
        {
          event: 'unlabeled',
          created_at: '2026-01-01T00:00:03Z',
          label: { name: 'security-cleared' },
          actor: { login: 'se-bot' },
        },
        {
          event: 'labeled',
          created_at: '2026-01-01T00:00:04Z',
          label: { name: 'security-cleared' },
          actor: { login: 'se-bot' },
        },
      ]),
    });
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
  });

  it('[AC:I278-3] does not count a label when the labeled event time matches a commit event', () => {
    const result = runCli([], {
      CHANGED_FILES: 'src/sldtp/auth/session.ts\n',
      PR_LABELS: 'security-cleared',
      PR_BODY: 'Part of #278',
      HEAD_SHA: SHA,
      PR_TIMELINE: timeline([
        {
          event: 'committed',
          sha: SHA,
          author: { date: '2026-01-01T00:00:00Z' },
        },
        {
          event: 'labeled',
          created_at: '2026-01-01T00:00:00Z',
          label: { name: 'security-cleared' },
          actor: { login: 'se-bot' },
        },
      ]),
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('ambiguous timeline');
    expect(result.stderr).toContain(REVALIDATE);
  });

  it('[AC:I278-3] evaluates with base pr-gates.mjs when the PR rewrites the script', () => {
    const cwd = initRepo();
    seedBaseGates(cwd);
    const base = git(cwd, ['rev-parse', 'HEAD']);
    git(cwd, ['checkout', '-b', 'pr']);
    writeRel(cwd, 'scripts/ci/pr-gates.mjs', 'process.exit(0);\n');
    writeRel(cwd, 'src/sldtp/auth/a.ts', 'v2\n');
    git(cwd, ['add', '.']);
    git(cwd, ['commit', '-m', 'rewrite evaluator']);
    const head = git(cwd, ['rev-parse', 'HEAD']);
    const fromHead = spawnSync(
      process.execPath,
      [path.join(cwd, 'scripts/ci/pr-gates.mjs')],
      {
        encoding: 'utf8',
        cwd,
        env: {
          ...process.env,
          CHANGED_FILES: 'src/sldtp/auth/a.ts\n',
          PR_LABELS: '',
          PR_BODY: 'Part of #278',
        },
      },
    );
    const fromBase = evalFromBase(cwd, base, head, {
      PR_LABELS: '',
      PR_BODY: 'Part of #278',
    });
    expect(fromHead.status).toBe(0);
    expect(fromBase.status).toBe(1);
    expect(fromBase.stderr).toContain('missing label security-cleared');
  });

  it('[AC:I278-3] evaluates with base gates.yml when the PR drops a path rule', () => {
    const cwd = initRepo();
    seedBaseGates(cwd);
    const base = git(cwd, ['rev-parse', 'HEAD']);
    git(cwd, ['checkout', '-b', 'pr']);
    writeRel(
      cwd,
      '.github/gates.yml',
      `gates:
  - paths:
      - never-matches/**
    labels:
      - security-cleared
actors:
  security-cleared:
    - se-bot
`,
    );
    writeRel(cwd, 'src/sldtp/auth/a.ts', 'v2\n');
    git(cwd, ['add', '.']);
    git(cwd, ['commit', '-m', 'drop auth gate']);
    const head = git(cwd, ['rev-parse', 'HEAD']);
    const fromHead = spawnSync(
      process.execPath,
      [
        path.join(cwd, 'scripts/ci/pr-gates.mjs'),
        '--config',
        path.join(cwd, '.github/gates.yml'),
      ],
      {
        encoding: 'utf8',
        cwd,
        env: {
          ...process.env,
          CHANGED_FILES: 'src/sldtp/auth/a.ts\n',
          PR_LABELS: '',
          PR_BODY: 'Part of #278',
        },
      },
    );
    const fromBase = evalFromBase(cwd, base, head, {
      PR_LABELS: '',
      PR_BODY: 'Part of #278',
    });
    expect(fromHead.status).toBe(0);
    expect(fromBase.status).toBe(1);
    expect(fromBase.stderr).toContain('missing label security-cleared');
  });

  it('[AC:I278-3] does not gate on develop-only changes when the PR does not touch that path', () => {
    const cwd = initRepo();
    seedBaseGates(cwd);
    git(cwd, ['checkout', '-b', 'pr']);
    writeRel(cwd, 'README.md', 'pr\n');
    git(cwd, ['add', '.']);
    git(cwd, ['commit', '-m', 'pr ungated']);
    git(cwd, ['checkout', 'develop']);
    writeRel(cwd, 'src/sldtp/auth/a.ts', 'develop-only\n');
    git(cwd, ['add', '.']);
    git(cwd, ['commit', '-m', 'develop gated']);
    const base = git(cwd, ['rev-parse', 'HEAD']);
    git(cwd, ['checkout', 'pr']);
    const head = git(cwd, ['rev-parse', 'HEAD']);
    const twoDot = git(cwd, [
      'diff',
      '--name-only',
      '--no-renames',
      base,
      head,
    ]).split('\n');
    const threeDot = git(cwd, [
      'diff',
      '--name-only',
      '--no-renames',
      `${base}...${head}`,
    ]).split('\n');
    expect(twoDot).toContain('src/sldtp/auth/a.ts');
    expect(threeDot).not.toContain('src/sldtp/auth/a.ts');
    expect(threeDot).toContain('README.md');
    const fromBase = evalFromBase(cwd, base, head, {
      PR_LABELS: '',
      PR_BODY: 'Part of #278',
    });
    expect(fromBase.stderr).toBe('');
    expect(fromBase.status).toBe(0);
  });

  it('[AC:I278-3] fails closed when the evaluator is not on base', () => {
    const cwd = initRepo();
    const base = git(cwd, ['rev-parse', 'HEAD']);
    git(cwd, ['checkout', '-b', 'pr']);
    writeRel(cwd, 'src/sldtp/auth/a.ts', 'v2\n');
    git(cwd, ['add', '.']);
    git(cwd, ['commit', '-m', 'no gates on base']);
    const head = git(cwd, ['rev-parse', 'HEAD']);
    const result = evalFromBase(cwd, base, head, {
      PR_LABELS: '',
      PR_BODY: 'Part of #278',
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toBe('gates not yet on base\n');
  });
});

describe('main head-pinned security-cleared', () => {
  const mainBind = (
    cwd: string,
    before: string,
    head: string,
    extraTimeline: readonly unknown[] = [],
  ): CliResult => {
    const base = git(cwd, ['rev-parse', 'develop']);
    return bindEnv(cwd, {
      CHANGED_FILES: 'src/sldtp/auth/a.ts\n',
      PR_LABELS: 'security-cleared',
      PR_BODY: 'Part of #278',
      BASE_REF: 'main',
      HEAD_REF: 'hotfix/session',
      BASE_SHA: base,
      HEAD_SHA: head,
      PR_TIMELINE: timeline([
        ...labeledAt(
          'security-cleared',
          'se-bot',
          before,
          '2026-01-01T00:00:00Z',
          '2026-01-01T00:00:01Z',
        ),
        ...extraTimeline,
      ]),
    });
  };

  it('[AC:I278-3] on main, a commit after security-cleared does not count', () => {
    const cwd = initRepo();
    git(cwd, ['checkout', '-b', 'hotfix/session']);
    writeRel(cwd, 'src/sldtp/auth/a.ts', 'v2\n');
    git(cwd, ['add', '.']);
    git(cwd, ['commit', '-m', 'gated']);
    const before = git(cwd, ['rev-parse', 'HEAD']);
    writeRel(cwd, 'README.md', 'after label\n');
    git(cwd, ['add', '.']);
    git(cwd, ['commit', '-m', 'ungated push']);
    const after = git(cwd, ['rev-parse', 'HEAD']);
    const result = mainBind(cwd, before, after, [
      {
        event: 'committed',
        sha: after,
        author: { date: '2026-01-01T00:00:02Z' },
      },
    ]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`given at ${before}`);
    expect(result.stderr).toContain('not at current head');
    expect(result.stderr).toContain(REVALIDATE);
  });

  it('[AC:I278-3] on main, security-cleared at the current head counts', () => {
    const cwd = initRepo();
    git(cwd, ['checkout', '-b', 'hotfix/session']);
    writeRel(cwd, 'src/sldtp/auth/a.ts', 'v2\n');
    git(cwd, ['add', '.']);
    git(cwd, ['commit', '-m', 'gated']);
    const head = git(cwd, ['rev-parse', 'HEAD']);
    const result = mainBind(cwd, head, head);
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
  });

  it('[AC:I278-3] on main, a workflow-only change after the label does not count', () => {
    const cwd = initRepo();
    git(cwd, ['checkout', '-b', 'hotfix/session']);
    writeRel(cwd, 'src/sldtp/auth/a.ts', 'v2\n');
    git(cwd, ['add', '.']);
    git(cwd, ['commit', '-m', 'gated']);
    const before = git(cwd, ['rev-parse', 'HEAD']);
    writeRel(cwd, '.github/workflows/extra.yml', 'name: extra\n');
    git(cwd, ['add', '.']);
    git(cwd, ['commit', '-m', 'workflow only']);
    const after = git(cwd, ['rev-parse', 'HEAD']);
    const result = mainBind(cwd, before, after, [
      {
        event: 'committed',
        sha: after,
        author: { date: '2026-01-01T00:00:02Z' },
      },
    ]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`given at ${before}`);
    expect(result.stderr).toContain('not at current head');
    expect(result.stderr).toContain(REVALIDATE);
  });
});

describe('process overlaps and exclusive PR', () => {
  it('fails a process-path PR with no Overlaps: section', () => {
    const result = runRepo({
      CHANGED_FILES: '.github/workflows/ci.yml\n',
      PR_LABELS: 'cto-approved',
      PR_BODY: 'Part of #278',
      BASE_REF: 'develop',
      HEAD_SHA: SHA,
      PR_TIMELINE: timeline(labeledAt('cto-approved', 'davxdo', SHA)),
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('missing Overlaps: section');
  });

  it('passes a process-path PR with Overlaps: none, checked', () => {
    const result = runRepo({
      CHANGED_FILES: '.github/workflows/ci.yml\n',
      PR_LABELS: 'cto-approved',
      PR_BODY: PROCESS_BODY,
      BASE_REF: 'develop',
      HEAD_SHA: SHA,
      PR_TIMELINE: timeline(labeledAt('cto-approved', 'davxdo', SHA)),
    });
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
  });

  it('passes a process-path PR with ## Overlaps heading and no colon', () => {
    const result = runRepo({
      CHANGED_FILES: '.github/workflows/ci.yml\n',
      PR_LABELS: 'cto-approved',
      PR_BODY: 'Part of #278\n\n## Overlaps\n\n#302, #303 (folded).\n',
      BASE_REF: 'develop',
      HEAD_SHA: SHA,
      PR_TIMELINE: timeline(labeledAt('cto-approved', 'davxdo', SHA)),
    });
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
  });

  it('fails an empty Overlaps section with or without a colon', () => {
    for (const heading of ['## Overlaps', '## Overlaps:', 'Overlaps:']) {
      const result = runRepo({
        CHANGED_FILES: '.github/workflows/ci.yml\n',
        PR_LABELS: 'cto-approved',
        PR_BODY: `Part of #278\n\n${heading}\n\n## Scope\n\nEvaluator.\n`,
        BASE_REF: 'develop',
        HEAD_SHA: SHA,
        PR_TIMELINE: timeline(labeledAt('cto-approved', 'davxdo', SHA)),
      });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain('missing Overlaps: section');
    }
  });

  it('fails when another open non-draft PR touches process paths', () => {
    const result = runRepo({
      CHANGED_FILES: '.github/workflows/ci.yml\n',
      PR_LABELS: 'cto-approved',
      PR_BODY: PROCESS_BODY,
      BASE_REF: 'develop',
      HEAD_SHA: SHA,
      PR_NUMBER: '308',
      PR_TIMELINE: timeline(labeledAt('cto-approved', 'davxdo', SHA)),
      PROCESS_OPEN_PRS: JSON.stringify([
        { number: 286, files: ['.github/workflows/ci.yml'] },
      ]),
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      'process PR in flight: #286 (paths: .github/workflows/ci.yml)',
    );
  });

  it('counts a rename out of a process path as still in flight', () => {
    const result = runRepo({
      CHANGED_FILES: '.github/workflows/ci.yml\n',
      PR_LABELS: 'cto-approved',
      PR_BODY: PROCESS_BODY,
      BASE_REF: 'develop',
      HEAD_SHA: SHA,
      PR_NUMBER: '308',
      PR_TIMELINE: timeline(labeledAt('cto-approved', 'davxdo', SHA)),
      PROCESS_OPEN_PRS: JSON.stringify([
        {
          number: 286,
          files: [
            {
              filename: 'docs/moved.yml',
              previous_filename: '.github/workflows/ci.yml',
            },
          ],
        },
      ]),
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      'process PR in flight: #286 (paths: .github/workflows/ci.yml)',
    );
  });

  it('ignores a draft process PR still in flight', () => {
    const result = runRepo({
      CHANGED_FILES: '.github/workflows/ci.yml\n',
      PR_LABELS: 'cto-approved',
      PR_BODY: PROCESS_BODY,
      BASE_REF: 'develop',
      HEAD_SHA: SHA,
      PR_NUMBER: '308',
      PR_TIMELINE: timeline(labeledAt('cto-approved', 'davxdo', SHA)),
      PROCESS_OPEN_PRS: JSON.stringify([
        {
          number: 286,
          draft: true,
          files: ['.github/workflows/ci.yml'],
        },
      ]),
    });
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
  });

  it('does not require Overlaps: for a non-process path', () => {
    const result = runRepo({
      CHANGED_FILES: 'README.md\n',
      PR_LABELS: '',
      PR_BODY: 'Part of #278',
      BASE_REF: 'develop',
    });
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
  });
});

describe('main head-pinned extras', () => {
  it('[AC:I278-3] release into main: later commit unbinds head-pinned security-cleared', () => {
    const { origin, cwd } = cloneOrigin();
    git(origin, ['checkout', '--detach', 'HEAD']);
    git(cwd, ['checkout', '-b', 'release/1.2.0']);
    const before = git(cwd, ['rev-parse', 'HEAD']);
    writeRel(cwd, 'docs/note.md', 'after label\n');
    git(cwd, ['add', '.']);
    git(cwd, ['commit', '-m', 'after label']);
    const after = git(cwd, ['rev-parse', 'HEAD']);
    git(cwd, ['push', 'origin', `${after}:develop`]);
    const result = spawnSync(
      process.execPath,
      [
        script,
        '--config',
        path.join(repoRoot, '.github/gates.yml'),
        '--repo',
        cwd,
      ],
      {
        encoding: 'utf8',
        cwd,
        env: {
          ...process.env,
          PROCESS_OPEN_PRS: '[]',
          CHANGED_FILES: 'src/features/auth/session.ts\n',
          PR_BODY: 'Part of #278',
          BASE_REF: 'main',
          HEAD_REF: 'release/1.2.0',
          HEAD_SHA: after,
          PR_LABELS: 'cto-approved,security-cleared',
          PR_TIMELINE: timeline([
            ...labeledAt(
              'cto-approved',
              'davxdo',
              before,
              '2026-01-01T00:00:00Z',
              '2026-01-01T00:00:01Z',
            ),
            {
              event: 'labeled',
              created_at: '2026-01-01T00:00:02Z',
              label: { name: 'security-cleared' },
              actor: { login: 'davxdo' },
            },
            {
              event: 'committed',
              sha: after,
              author: { date: '2026-01-01T00:00:03Z' },
            },
          ]),
        },
      },
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('security-cleared');
    expect(result.stderr).toContain(`given at ${before}`);
    expect(result.stderr).toContain('not at current head');
  });

  it('[AC:I278-3] on main, a workflow-only commit unbinds cto-approved', () => {
    const cwd = initRepo();
    git(cwd, ['checkout', '-b', 'hotfix/session']);
    writeRel(cwd, 'src/sldtp/auth/a.ts', 'v2\n');
    git(cwd, ['add', '.']);
    git(cwd, ['commit', '-m', 'gated']);
    const before = git(cwd, ['rev-parse', 'HEAD']);
    writeRel(cwd, '.github/workflows/extra.yml', 'name: extra\n');
    git(cwd, ['add', '.']);
    git(cwd, ['commit', '-m', 'workflow only']);
    const after = git(cwd, ['rev-parse', 'HEAD']);
    const result = spawnSync(
      process.execPath,
      [
        script,
        '--config',
        path.join(repoRoot, '.github/gates.yml'),
        '--repo',
        cwd,
      ],
      {
        encoding: 'utf8',
        cwd,
        env: {
          ...process.env,
          PROCESS_OPEN_PRS: '[]',
          CHANGED_FILES: 'src/sldtp/auth/a.ts\n.github/workflows/extra.yml\n',
          PR_BODY: PROCESS_BODY,
          BASE_REF: 'main',
          HEAD_REF: 'hotfix/session',
          BASE_SHA: git(cwd, ['rev-parse', 'develop']),
          HEAD_SHA: after,
          PR_LABELS: 'cto-approved,security-cleared',
          PR_TIMELINE: timeline([
            ...labeledAt(
              'cto-approved',
              'davxdo',
              before,
              '2026-01-01T00:00:00Z',
              '2026-01-01T00:00:01Z',
            ),
            {
              event: 'committed',
              sha: after,
              author: { date: '2026-01-01T00:00:02Z' },
            },
            {
              event: 'labeled',
              created_at: '2026-01-01T00:00:03Z',
              label: { name: 'security-cleared' },
              actor: { login: 'davxdo' },
            },
          ]),
        },
      },
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('cto-approved');
    expect(result.stderr).toContain(`given at ${before}`);
    expect(result.stderr).toContain('gated patch changed');
  });
});

describe('workflow', () => {
  it('[AC:I278-5] re-runs on label and body events for develop, main, and release/**', () => {
    const yml = readFileSync(
      path.join(repoRoot, '.github/workflows/gates.yml'),
      'utf8',
    );
    for (const event of [
      'opened',
      'synchronize',
      'labeled',
      'unlabeled',
      'edited',
      'reopened',
      'ready_for_review',
    ]) {
      expect(yml).toContain(event);
    }
    expect(yml).toContain('release/**');
    expect(yml).toContain('develop');
    expect(yml).toContain('main');
    expect(yml).toContain('name: gates / evaluate');
    expect(yml).toMatch(/\n {2}evaluate:\n {4}name: gates \/ evaluate\n/);
    expect(yml).not.toContain('statuses: write');
    expect(yml).toContain('--no-renames');
    expect(yml).toContain('"$BASE_SHA...$HEAD_SHA"');
    expect(yml).not.toContain('"$BASE_SHA" "$HEAD_SHA"');
    expect(yml).toContain('fetch-depth: 0');
    expect(yml).toContain('BASE_REF:');
    expect(yml).toContain('HEAD_REF:');
    expect(yml).toContain('pull-requests: read');
    expect(yml).toContain(
      'pull_request_target: never run or check out head code here.',
    );
    expect(yml).toContain('pull_request_target:');
    expect(yml).not.toMatch(/\n {2}pull_request:/);
    expect(yml).toContain(`ref: \${{ github.event.pull_request.base.sha }}`);
    expect(yml).toContain('persist-credentials: false');
    expect(yml).toContain(
      `git fetch --no-tags origin "pull/\${PR_NUMBER}/head"`,
    );
    expect(yml).toContain('git show "$BASE_SHA:scripts/ci/pr-gates.mjs"');
    expect(yml).toContain('git show "$BASE_SHA:.github/gates.yml"');
    expect(yml).toContain('gates not yet on base');
    expect(yml).toContain('node "$RUNNER_TEMP/pr-gates.mjs"');
    expect(yml).not.toContain('| node scripts/ci/pr-gates.mjs');
    expect(yml).not.toContain('pull-requests: write');
    expect(yml).not.toContain(
      `ref: \${{ github.event.pull_request.head.sha }}`,
    );
    expect(yml).not.toContain('pnpm');
    expect(yml).not.toContain('npm ');
    expect(yml).not.toContain('actions/setup');
    expect(yml).not.toContain('secrets.');
    expect(
      existsSync(path.join(repoRoot, '.github/workflows/gates-invalidate.yml')),
    ).toBe(false);
  });
});
