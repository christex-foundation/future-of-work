// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..',
);

const WORKFLOW = path.join(repoRoot, '.github/workflows/acceptance.yml');
const PLAYWRIGHT_CONFIG = path.join(repoRoot, 'playwright.config.ts');
const SECRET_GUARD =
  "github.event_name != 'pull_request' && github.ref == 'refs/heads/develop'";
const ARTIFACT_PATHS = [
  'test-results/report.json',
  'test-results/junit.xml',
] as const;

interface WorkflowJob {
  readonly name: string;
  readonly ifClause: string | undefined;
  readonly body: string;
}

function stripFullLineComments(text: string): string {
  return text
    .split('\n')
    .map((line) => (line.trimStart().startsWith('#') ? '' : line))
    .join('\n');
}

function parseJobs(workflow: string): readonly WorkflowJob[] {
  const stripped = stripFullLineComments(workflow);
  const jobsIndex = stripped.search(/^jobs:\s*$/m);
  if (jobsIndex < 0) {
    return [];
  }
  const jobsBlock = stripped.slice(jobsIndex);
  const jobs: WorkflowJob[] = [];
  const jobRe = /^ {2}([A-Za-z0-9_-]+):\s*$/gm;
  const matches = [...jobsBlock.matchAll(jobRe)];
  for (const [index, match] of matches.entries()) {
    const name = match[1];
    if (name === undefined || match.index === undefined) {
      continue;
    }
    const start = match.index + match[0].length;
    const end = matches[index + 1]?.index ?? jobsBlock.length;
    const body = jobsBlock.slice(start, end);
    const ifMatch = /^ {4}if:\s*(.+)\s*$/m.exec(body);
    jobs.push({
      name,
      ifClause: ifMatch?.[1]?.trim(),
      body,
    });
  }
  return jobs;
}

function secretRefs(text: string): readonly string[] {
  return [...text.matchAll(/secrets\.[A-Z0-9_]+/g)].map((match) => match[0]);
}

function jobIsGuarded(job: WorkflowJob): boolean {
  const clause = (job.ifClause ?? '').replace(/\s+/g, ' ');
  return clause.includes(SECRET_GUARD);
}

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

describe('acceptance.yml secret and artifact guards', () => {
  it('does not let a pull_request job reach any secrets. reference without the develop-ref guard', () => {
    const workflow = readFileSync(WORKFLOW, 'utf8');
    const unguarded: string[] = [];
    for (const job of parseJobs(workflow)) {
      const refs = secretRefs(job.body);
      if (refs.length === 0) {
        continue;
      }
      if (!jobIsGuarded(job)) {
        unguarded.push(
          `${job.name}: ${refs.join(', ')} (if: ${job.ifClause ?? 'none'})`,
        );
      }
    }
    const topLevel = secretRefs(
      stripFullLineComments(workflow).split(/^jobs:\s*$/m)[0] ?? '',
    );
    expect(topLevel, 'workflow-level secrets').toEqual([]);
    expect(unguarded).toEqual([]);
  });

  it('uploads only report.json and junit.xml from the acceptance artifact', () => {
    const workflow = readFileSync(WORKFLOW, 'utf8');
    const lists = uploadArtifactPathLists(workflow);
    expect(lists.length).toBeGreaterThan(0);
    for (const list of lists) {
      expect(list).toEqual([...ARTIFACT_PATHS]);
    }
  });

  it('turns traces, screenshots and video off in CI and never sets extraHTTPHeaders', () => {
    const config = readFileSync(PLAYWRIGHT_CONFIG, 'utf8');
    expect(config).not.toMatch(/extraHTTPHeaders/);
    expect(config).not.toMatch(/x-vercel-protection-bypass/);
    expect(config).toMatch(/retries:\s*0/);
    expect(config).toMatch(/trace:\s*inCi\s*\?\s*'off'/);
    expect(config).toMatch(/screenshot:\s*inCi\s*\?\s*'off'/);
    expect(config).toMatch(/video:\s*inCi\s*\?\s*'off'/);
  });
});
