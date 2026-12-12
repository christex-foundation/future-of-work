// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { hasBareAcTag } from '../../../scripts/parse-ac.ts';
import { ac, JOURNEY_BOX, journey } from '../support/ac';
import { AC_ISSUE_BY_ID } from '../support/ac-issue-map.ts';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..',
);

const TEST_FILE = /\.(?:spec|test)\.tsx?$/;
const TITLE_CALL = /\b(?:test|it)\(\s*(['`])([\s\S]*?)\1/g;

function walk(dir: string, out: string[]): void {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(abs, out);
      continue;
    }
    if (TEST_FILE.test(entry.name)) out.push(abs);
  }
}

describe('acceptance title grammar', () => {
  it('ac() emits [AC:#<issue>/<ID>] for uniquely mapped IDs', () => {
    expect(ac('G5')).toBe('[AC:#242/G5]');
    expect(ac('H1', 'H2')).toBe('[AC:#114/H1][AC:#114/H2]');
    expect(journey(0)).toBe('[AC:#242/I242-4]');
    expect(journey(1)).toBe('[AC:#242/I242-5]');
    expect(journey(12, 'I107-1')).toBe('[AC:#242/I242-16][AC:#107/I107-1]');
    expect(journey(1)).not.toContain('[AC:#242/G5]');
    expect(journey(1)).not.toContain('[AC:#242/I242-1]');
    expect(journey(1)).not.toContain('I111-5');
    expect(journey(1)).not.toContain('I242-12');
    expect(Object.keys(JOURNEY_BOX)).not.toContain('8');
  });

  it('ac() leaves duplicate-board IDs unscoped until QA maps them', () => {
    expect(ac('S4')).toBe('[AC:S4]');
    expect(AC_ISSUE_BY_ID.S4).toBeUndefined();
  });

  it('ac() accepts an issue-scoped ID to pin a duplicate to one issue', () => {
    expect(ac('#115/S4')).toBe('[AC:#115/S4]');
    expect(ac('#120/S7', 'G2')).toBe('[AC:#120/S7][AC:#121/G2]');
  });

  it('ac() rejects a malformed issue-scoped ID', () => {
    expect(() => ac('#0/S4')).toThrow(/invalid issue-scoped id/);
    expect(() => ac('#115/Word')).toThrow(/invalid issue-scoped id/);
    expect(() => ac('#115/')).toThrow(/invalid issue-scoped id/);
  });

  it('fails when a spec title uses the bare [AC:ID] form', () => {
    const files: string[] = [];
    walk(path.join(repoRoot, 'tests/acceptance/specs'), files);
    const hits: string[] = [];
    for (const abs of files) {
      const text = readFileSync(abs, 'utf8');
      TITLE_CALL.lastIndex = 0;
      let match = TITLE_CALL.exec(text);
      while (match) {
        const quote = match[1];
        const title = match[2] ?? '';
        if (quote === '`' && title.includes('${')) {
          match = TITLE_CALL.exec(text);
          continue;
        }
        if (hasBareAcTag(title)) {
          hits.push(`${path.relative(repoRoot, abs)}: ${title}`);
        }
        match = TITLE_CALL.exec(text);
      }
    }
    expect(hits).toEqual([]);
  });
});
