// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { isAcId, parseAcIds, tickableAcIds } from '../../scripts/parse-ac';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);

describe('parseAcIds', () => {
  it('reads one or more [AC:ID] tags from a title', () => {
    expect(parseAcIds('[AC:G5] journey')).toEqual(['G5']);
    expect(parseAcIds('[AC:G2][AC:S7] security headers')).toEqual(['G2', 'S7']);
    expect(parseAcIds('[AC:I242-1][AC:OFL-01a] local ids')).toEqual([
      'I242-1',
      'OFL-01a',
    ]);
  });

  it('skips tags that are not board IDs', () => {
    expect(parseAcIds('[AC:] empty')).toEqual([]);
    expect(parseAcIds('[AC:1] leading digit')).toEqual([]);
    expect(parseAcIds('[AC:Word] plain word')).toEqual([]);
    expect(parseAcIds('[AC: foo] space')).toEqual([]);
    expect(parseAcIds('[AC:G5_1] underscore')).toEqual([]);
    expect(parseAcIds('no tags here')).toEqual([]);
  });

  it('still returns IDs when the title is also quarantined', () => {
    expect(parseAcIds('[AC:I274-2][quarantine #274] share card')).toEqual([
      'I274-2',
    ]);
  });

  it('tickableAcIds is empty when the title is quarantined', () => {
    expect(tickableAcIds('[AC:I274-2][quarantine #274] share card')).toEqual(
      [],
    );
    expect(tickableAcIds('[AC:G5] journey')).toEqual(['G5']);
  });
});

describe('isAcId', () => {
  it('accepts board id_map values and rejects other tokens', () => {
    expect(isAcId('G5')).toBe(true);
    expect(isAcId('I242-1')).toBe(true);
    expect(isAcId('OFL-01a')).toBe(true);
    expect(isAcId('H12')).toBe(true);
    expect(isAcId('Word')).toBe(false);
    expect(isAcId('Set')).toBe(false);
    expect(isAcId('The')).toBe(false);
    expect(isAcId('CI')).toBe(false);
    expect(isAcId('Rate-limit')).toBe(false);
    expect(isAcId('**H12**:')).toBe(false);
    expect(isAcId('1G')).toBe(false);
    expect(isAcId('G_5')).toBe(false);
    expect(isAcId('')).toBe(false);
  });
});

describe('shared parser wiring', () => {
  it('is the module tick and quarantine import for [AC:ID] tags', () => {
    const tick = readFileSync(path.join(repoRoot, 'scripts/tick.ts'), 'utf8');
    const quarantine = readFileSync(
      path.join(repoRoot, 'tests/acceptance/support/quarantine.ts'),
      'utf8',
    );
    expect(tick).toMatch(/from ['"]\.\/parse-ac\.ts['"]/);
    expect(quarantine).toMatch(/from ['"].*scripts\/parse-ac\.ts['"]/);
    expect(tick).not.toMatch(/\[AC:\(/);
    expect(quarantine).not.toMatch(/\[AC:\(/);
  });
});
