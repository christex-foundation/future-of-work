// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..',
);

const SHA_RE = /^[0-9a-f]{40}$/;
const JOB_HEAD_RE = /^ {2}([A-Za-z][A-Za-z0-9_-]*):$/gm;
const USES_RE = /^\s+(?:- )?uses: (.+)$/gm;

const EXPECTED_JOBS = [
  'changes',
  'hygiene',
  'check',
  'audit',
  'image',
  'gitleaks',
  'semgrep',
  'ruleset',
  'csp',
  'policy',
  'bundle',
  'ci',
] as const;

const read = (rel: string): string =>
  fs.readFileSync(path.join(repoRoot, rel), 'utf8');

describe('ci workflow', () => {
  const yaml = read('.github/workflows/ci.yml');
  const pnpmAction = read('.github/actions/cache-pnpm/action.yml');
  const nextAction = read('.github/actions/cache-next/action.yml');

  it('[AC:I277-1] restores the pnpm store keyed on pnpm-lock.yaml', () => {
    expect(yaml).toContain('uses: ./.github/actions/cache-pnpm');
    expect(pnpmAction).toContain("hashFiles('pnpm-lock.yaml')");
    expect(pnpmAction).toContain('pnpm store path');
    expect(pnpmAction).toMatch(/uses: actions\/cache@[0-9a-f]{40} # v4\.2\.4/);
  });

  it('[AC:I277-1] restores .next/cache keyed on the lockfile and a source hash', () => {
    expect(yaml).toContain('uses: ./.github/actions/cache-next');
    expect(nextAction).toContain('.next/cache');
    expect(nextAction).toContain("hashFiles('pnpm-lock.yaml')");
    expect(nextAction).toContain("hashFiles('src/**/*.js'");
    expect(nextAction).toContain('src/**/*.ts');
    expect(nextAction).toContain('next.config.ts');
  });

  it('[AC:I277-2] cancels superseded PR runs and never cancels develop or main', () => {
    expect(yaml).toContain('github.event.pull_request.number || github.ref');
    expect(yaml).toContain(
      'cancel-in-progress: ${' + "{ github.event_name == 'pull_request' }}",
    );
    expect(yaml).not.toMatch(/cancel-in-progress:\s*true\s*$/m);
  });

  it('[AC:I277-4] keeps the same job set as before this change', () => {
    const jobsBlock = yaml.split(/^jobs:\n/m)[1] ?? '';
    const jobs = [...jobsBlock.matchAll(JOB_HEAD_RE)].map((match) => match[1]);
    expect(jobs).toEqual([...EXPECTED_JOBS]);
  });

  it('pins third-party actions to a full SHA', () => {
    const sources = [yaml, pnpmAction, nextAction];
    const uses = sources.flatMap((text) =>
      [...text.matchAll(USES_RE)].map((match) => match[1] ?? ''),
    );
    expect(uses.length).toBeGreaterThan(0);
    for (const spec of uses) {
      if (spec.startsWith('./')) continue;
      const at = spec.lastIndexOf('@');
      const pin = at >= 0 ? spec.slice(at + 1).split(/\s/)[0] : '';
      expect({ spec, pin, ok: SHA_RE.test(pin ?? '') }).toEqual({
        spec,
        pin,
        ok: true,
      });
    }
  });
});
