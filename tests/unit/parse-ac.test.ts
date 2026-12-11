// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import {
  acKey,
  hasBareAcTag,
  isAcId,
  parseAcIds,
  parseAcRefs,
  parseUnscopedAcIds,
  tickableAcIds,
  tickableAcRefs,
} from '../../scripts/parse-ac';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);

describe('parseAcRefs', () => {
  it('reads scoped [AC:#<issue>/<ID>] tags from a title', () => {
    expect(parseAcRefs('[AC:#242/G5] journey')).toEqual([
      { issue: 242, id: 'G5' },
    ]);
    expect(parseAcRefs('[AC:#121/G2][AC:#120/S7] security headers')).toEqual([
      { issue: 121, id: 'G2' },
      { issue: 120, id: 'S7' },
    ]);
    expect(parseAcRefs('[AC:#242/I242-1][AC:#125/OFL-01a] local ids')).toEqual([
      { issue: 242, id: 'I242-1' },
      { issue: 125, id: 'OFL-01a' },
    ]);
    expect(parseAcRefs('[AC:#115/S4] collision')).toEqual([
      { issue: 115, id: 'S4' },
    ]);
  });

  it('does not treat bare [AC:ID] as a scoped ref', () => {
    expect(parseAcRefs('[AC:G5] journey')).toEqual([]);
    expect(parseAcRefs('[AC:S4] spec')).toEqual([]);
    expect(parseAcIds('[AC:G5] journey')).toEqual([]);
  });

  it('skips tags that are not board IDs', () => {
    expect(parseAcRefs('[AC:#1/] empty')).toEqual([]);
    expect(parseAcRefs('[AC:#1/1] leading digit')).toEqual([]);
    expect(parseAcRefs('[AC:#1/Word] plain word')).toEqual([]);
    expect(parseAcRefs('[AC:#0/G5] issue zero')).toEqual([]);
    expect(parseAcRefs('[AC:#/G5] missing issue')).toEqual([]);
    expect(parseAcRefs('no tags here')).toEqual([]);
  });

  it('still returns scoped refs when the title is also quarantined', () => {
    expect(parseAcRefs('[AC:#274/I274-2][quarantine #274] share card')).toEqual(
      [{ issue: 274, id: 'I274-2' }],
    );
  });

  it('tickableAcRefs is empty when the title is quarantined', () => {
    expect(
      tickableAcRefs('[AC:#274/I274-2][quarantine #274] share card'),
    ).toEqual([]);
    expect(tickableAcRefs('[AC:#242/G5] journey')).toEqual([
      { issue: 242, id: 'G5' },
    ]);
    expect(tickableAcIds('[AC:#242/G5] journey')).toEqual(['#242/G5']);
    expect(tickableAcIds('[AC:G5] journey')).toEqual([]);
  });
});

describe('parseUnscopedAcIds', () => {
  it('reads legacy bare [AC:ID] tags and ignores scoped ones', () => {
    expect(parseUnscopedAcIds('[AC:G5] journey')).toEqual(['G5']);
    expect(parseUnscopedAcIds('[AC:S4] spec')).toEqual(['S4']);
    expect(parseUnscopedAcIds('[AC:#115/S4] spec')).toEqual([]);
    expect(parseUnscopedAcIds('[AC:#114/S4][AC:P1] mixed')).toEqual(['P1']);
    expect(hasBareAcTag('[AC:S4] spec')).toBe(true);
    expect(hasBareAcTag('[AC:#115/S4] spec')).toBe(false);
  });
});

describe('acKey', () => {
  it('is the (issue, ID) identity', () => {
    expect(acKey(115, 'S4')).toBe('115/S4');
    expect(acKey(114, 'S4')).toBe('114/S4');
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
  it('is the module tick and quarantine import for [AC:#N/ID] tags', () => {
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
