// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { describe, expect, it } from 'vitest';

import {
  diffCounts,
  formatCountLines,
} from '../../scripts/public-table-counts.mjs';

interface TableCount {
  readonly table: string;
  readonly count: number;
}

describe('diffCounts', () => {
  const users: TableCount = { table: 'users', count: 4 };
  const sponsors: TableCount = { table: 'sponsors', count: 2 };

  it('returns no mismatches when the lists have the same names and counts', () => {
    const first = [sponsors, users];
    const second = [users, sponsors];

    expect(diffCounts(first, second)).toEqual([]);
  });

  it('reports a table whose count changed', () => {
    const mismatches = diffCounts([users], [{ table: 'users', count: 5 }]);

    expect(mismatches).toEqual([{ table: 'users', first: 4, second: 5 }]);
  });

  it('reports a table that is present in only one list', () => {
    const mismatches = diffCounts(
      [{ table: 'gone', count: 1 }, users],
      [users, sponsors],
    );

    expect(mismatches).toEqual([
      { table: 'gone', first: 1, second: undefined },
      { table: 'sponsors', first: undefined, second: 2 },
    ]);
    const gone = mismatches[0];
    const added = mismatches[1];
    expect(gone).toHaveProperty('second', undefined);
    expect(added).toHaveProperty('first', undefined);
  });
});

describe('formatCountLines', () => {
  it('prints the heading and each table name with its count', () => {
    const text = formatCountLines('After seed 1', [
      { table: 'sponsors', count: 0 },
      { table: 'users', count: 4 },
    ]);

    expect(text).toBe('After seed 1\nsponsors 0\nusers 4\n');
    expect(text).not.toContain('=');
    expect(text).not.toContain('count');
  });
});
