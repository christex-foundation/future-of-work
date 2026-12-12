// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import {
  SECRET_GUARD,
  unguardedPullRequestSecretBindings,
} from '../support/workflow-secrets';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..',
);

const WORKFLOW = path.join(repoRoot, '.github/workflows/acceptance.yml');
const PLAYWRIGHT_CONFIG = path.join(repoRoot, 'playwright.config.ts');
const ARTIFACT_PATHS = [
  'test-results/report.json',
  'test-results/junit.xml',
] as const;

function uploadArtifactPathLists(workflow: string): readonly string[][] {
  const lines = workflow.split('\n');
  const lists: string[][] = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (!/uses:\s*actions\/upload-artifact@/.test(lines[i] ?? '')) {
      continue;
    }
    let pathIndent: number | undefined;
    const entries: string[] = [];
    for (let j = i + 1; j < lines.length; j += 1) {
      const line = lines[j] ?? '';
      if (/^\s+uses:/.test(line) && j !== i) {
        break;
      }
      if (/^ {2}[A-Za-z0-9_-]+:\s*$/.test(line)) {
        break;
      }
      const pathMatch = /^(\s+)path:\s*(.*)$/.exec(line);
      if (pathMatch) {
        pathIndent = pathMatch[1]?.length;
        const rest = (pathMatch[2] ?? '').trim();
        if (rest.length > 0 && rest !== '|' && rest !== '>') {
          entries.push(rest);
        }
        continue;
      }
      if (pathIndent === undefined) {
        continue;
      }
      const trimmed = line.trim();
      if (trimmed.length === 0) {
        continue;
      }
      const indent = line.length - line.trimStart().length;
      if (indent <= pathIndent && trimmed.endsWith(':')) {
        break;
      }
      if (indent > pathIndent) {
        entries.push(trimmed);
      }
    }
    lists.push(entries);
  }
  return lists;
}

function miniWorkflow(jobBody: string): string {
  return `
on:
  pull_request:
jobs:
  probe:
${jobBody}
`;
}

describe('acceptance.yml secret and artifact guards', () => {
  it('does not let a pull_request job reach secrets without the develop-ref guard', () => {
    const workflow = readFileSync(WORKFLOW, 'utf8');
    expect(unguardedPullRequestSecretBindings(workflow)).toEqual([]);
  });

  it('fails when an unguarded pull_request job uses secrets.NAME', () => {
    const workflow = miniWorkflow(`
    steps:
      - run: echo \${{ secrets.FOO }}
`);
    expect(unguardedPullRequestSecretBindings(workflow).join('\n')).toContain(
      'secrets.FOO',
    );
  });

  it("fails when an unguarded pull_request job uses secrets['NAME']", () => {
    const workflow = miniWorkflow(`
    env:
      TOKEN: \${{ secrets['FOO'] }}
    steps:
      - run: echo ok
`);
    expect(unguardedPullRequestSecretBindings(workflow).join('\n')).toContain(
      "secrets['FOO']",
    );
  });

  it('fails when an unguarded pull_request job uses secrets["NAME"]', () => {
    const workflow = miniWorkflow(`
    env:
      TOKEN: \${{ secrets["FOO"] }}
    steps:
      - run: echo ok
`);
    expect(unguardedPullRequestSecretBindings(workflow).join('\n')).toContain(
      'secrets["FOO"]',
    );
  });

  it('fails when an unguarded pull_request job uses secrets: inherit', () => {
    const workflow = miniWorkflow(`
    uses: org/repo/.github/workflows/reusable.yml@v1
    secrets: inherit
`);
    expect(unguardedPullRequestSecretBindings(workflow).join('\n')).toContain(
      'secrets: inherit',
    );
  });

  it('allows secrets.NAME, secrets[\'NAME\'], secrets["NAME"], and secrets: inherit behind the develop guard', () => {
    const workflow = `
on:
  pull_request:
jobs:
  signed-in:
    if: ${SECRET_GUARD}
    uses: org/repo/.github/workflows/reusable.yml@v1
    secrets: inherit
    env:
      A: \${{ secrets.FOO }}
      B: \${{ secrets['BAR'] }}
      C: \${{ secrets["BAZ"] }}
`;
    expect(unguardedPullRequestSecretBindings(workflow)).toEqual([]);
  });

  it('uploads only report.json and junit.xml from the acceptance artifact', () => {
    const workflow = readFileSync(WORKFLOW, 'utf8');
    const lists = uploadArtifactPathLists(workflow);
    expect(lists.length).toBe(1);
    expect(lists[0]).toEqual([...ARTIFACT_PATHS]);
    expect(workflow).toContain('name: acceptance-report');
    expect(workflow).not.toContain('acceptance-signed-in');
    expect(workflow).not.toMatch(/push:\s*\n\s+branches:/);
  });

  it('keeps CI traces on failure with no screencast, screenshots only on failure, video off, and never sets extraHTTPHeaders', () => {
    const config = readFileSync(PLAYWRIGHT_CONFIG, 'utf8');
    expect(config).not.toMatch(/extraHTTPHeaders/);
    expect(config).not.toMatch(/x-vercel-protection-bypass/);
    expect(config).toMatch(/retries:\s*0/);
    expect(config).not.toMatch(/maxFailures/);
    expect(config).not.toMatch(/test\.retry/);
    expect(config).toMatch(/mode:\s*'retain-on-failure'/);
    expect(config).toMatch(/screenshots:\s*false/);
    expect(config).toMatch(/screenshot:\s*'only-on-failure'/);
    expect(config).toMatch(/video:\s*'off'/);
  });
});
