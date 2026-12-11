// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { describe, expect, it } from 'vitest';

import { percentileNearestRank, serverTimingDurationMs } from '../support/p95';

describe('percentileNearestRank', () => {
  it('uses ceil(p * n) as the 1-based rank', () => {
    const twenty = Array.from({ length: 20 }, (_, i) => i + 1);
    expect(percentileNearestRank(twenty, 0.95)).toBe(19);
    expect(percentileNearestRank([10, 20, 30, 40], 0.95)).toBe(40);
    expect(percentileNearestRank([5, 1, 4, 2, 3], 0.5)).toBe(3);
  });

  it('refuses an empty sample list', () => {
    expect(() => percentileNearestRank([], 0.95)).toThrow(
      /at least one sample/,
    );
  });
});

describe('serverTimingDurationMs', () => {
  it('prefers total, then origin, then the largest dur', () => {
    expect(serverTimingDurationMs('app;dur=12.5, db;dur=3')).toBe(12.5);
    expect(serverTimingDurationMs('db;dur=3, total;dur=20, app;dur=12')).toBe(
      20,
    );
    expect(serverTimingDurationMs('origin;dur=9')).toBe(9);
    expect(serverTimingDurationMs('miss;desc="HIT"')).toBeUndefined();
    expect(serverTimingDurationMs('')).toBeUndefined();
  });
});
