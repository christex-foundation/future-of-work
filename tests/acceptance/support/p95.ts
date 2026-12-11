// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

/**
 * Nearest-rank percentile. Rank is `ceil(p * n)` (1-based) on the sorted
 * samples. `percentile` is in (0, 1].
 */
export function percentileNearestRank(
  samples: readonly number[],
  percentile: number,
): number {
  if (samples.length === 0) {
    throw new Error('percentileNearestRank requires at least one sample');
  }
  if (!(percentile > 0) || percentile > 1) {
    throw new Error('percentile must be in (0, 1]');
  }
  const sorted = [...samples].sort((a, b) => a - b);
  const rank = Math.ceil(percentile * sorted.length);
  const value = sorted[rank - 1];
  if (value === undefined) {
    throw new Error('percentileNearestRank: rank out of range');
  }
  return value;
}

/**
 * Origin duration in milliseconds from a Server-Timing header.
 * Prefers a `total` or `origin` metric; otherwise the largest `dur`.
 */
export function serverTimingDurationMs(header: string): number | undefined {
  const trimmed = header.trim();
  if (trimmed.length === 0) {
    return undefined;
  }
  const durs: { readonly name: string; readonly dur: number }[] = [];
  for (const part of trimmed.split(',')) {
    const name = (part.split(';')[0] ?? '').trim().toLowerCase();
    const match = /(?:^|;)\s*dur\s*=\s*([\d.]+)/i.exec(part);
    const raw = match?.[1];
    if (raw === undefined) {
      continue;
    }
    const dur = Number(raw);
    if (!Number.isFinite(dur)) {
      continue;
    }
    durs.push({ name, dur });
  }
  if (durs.length === 0) {
    return undefined;
  }
  const named = durs.find(
    (item) => item.name === 'total' || item.name === 'origin',
  );
  if (named !== undefined) {
    return named.dur;
  }
  return Math.max(...durs.map((item) => item.dur));
}
