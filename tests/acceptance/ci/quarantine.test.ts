// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { ac, quarantine } from '../support/ac';
import {
  findBareQuarantineMarkers,
  parseTitleMarkers,
  tickableAcIds,
} from '../support/quarantine';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..',
);

const TEST_FILE = /\.(?:test|spec)\.tsx?$/;

function walk(dir: string, out: string[]): void {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(abs, out);
      continue;
    }
    if (TEST_FILE.test(entry.name)) {
      out.push(abs);
    }
  }
}

describe('quarantine marker', () => {
  it('builds [quarantine #<issue>] for a positive issue number', () => {
    expect(quarantine(274)).toBe('[quarantine #274]');
    expect(`${ac('I274-2')}${quarantine(274)}`).toBe(
      '[AC:#274/I274-2][quarantine #274]',
    );
  });

  it('refuses a quarantine marker with no issue number', () => {
    expect(() => quarantine(0)).toThrow(/positive GitHub issue number/);
    expect(() => quarantine(-1)).toThrow(/positive GitHub issue number/);
    expect(() => quarantine(1.5)).toThrow(/positive GitHub issue number/);
  });

  it('does not tick [AC:ID] when the title is quarantined', () => {
    const title = `${ac('I274-2')}${quarantine(274)} share card`;
    expect(parseTitleMarkers(title).issue).toBe(274);
    expect(tickableAcIds(title)).toEqual([]);
    expect(tickableAcIds(`${ac('I274-2')} share card`)).toEqual([
      '#274/I274-2',
    ]);
  });

  it('ticks issue-scoped local criterion ids', () => {
    expect(ac('#316/I316-1')).toBe('[AC:#316/I316-1]');
    expect(tickableAcIds(`${ac('#316/I316-1')} admin step-up`)).toEqual([
      '#316/I316-1',
    ]);
    expect(
      parseTitleMarkers(`${ac('#316/I316-1')} admin step-up`).acIds,
    ).toEqual(['#316/I316-1']);
    expect(tickableAcIds(`${ac('#316/I316-5')} logout`)).toEqual([
      '#316/I316-5',
    ]);
  });

  it('treats [quarantine] without an issue number as bare', () => {
    expect(findBareQuarantineMarkers('[quarantine] still runs')).toEqual([
      '[quarantine]',
    ]);
    expect(findBareQuarantineMarkers('[quarantine #] still runs')).toEqual([
      '[quarantine #]',
    ]);
    expect(findBareQuarantineMarkers('[quarantine #274] still runs')).toEqual(
      [],
    );
    expect(tickableAcIds(`${ac('G9')}[quarantine] home`)).toEqual([]);
  });

  it('rejects bare [AC:I316-n] in acceptance specs', () => {
    const files: string[] = [];
    walk(path.join(repoRoot, 'tests/acceptance/specs'), files);
    const hits: string[] = [];
    const bare = /\[AC:I316-\d+\]/;
    for (const abs of files) {
      const text = readFileSync(abs, 'utf8');
      if (bare.test(text)) {
        hits.push(path.relative(repoRoot, abs));
      }
    }
    expect(hits).toEqual([]);
  });

  it('fails when a test file uses [quarantine] with no issue number', () => {
    const files: string[] = [];
    walk(path.join(repoRoot, 'tests'), files);
    walk(path.join(repoRoot, 'src'), files);
    const self = fileURLToPath(import.meta.url);
    const hits: string[] = [];
    for (const abs of files) {
      if (abs === self) {
        continue;
      }
      const text = readFileSync(abs, 'utf8');
      const bare = findBareQuarantineMarkers(text);
      if (bare.length > 0) {
        hits.push(`${path.relative(repoRoot, abs)}: ${bare.join(', ')}`);
      }
    }
    expect(hits).toEqual([]);
  });
});
