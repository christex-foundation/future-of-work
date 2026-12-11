// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

/**
 * Title prefix CI later parses to map a test to board criteria.
 * IDs are exactly the `id` column in the board id_map (H11, S6, I242-1, …).
 * Example: `[AC:G2][AC:S7] security headers are present`.
 */
export function ac(...ids: readonly string[]): string {
  return ids.map((id) => `[AC:${id}]`).join('');
}

/**
 * Title marker for a test that still runs and reports, but whose `[AC:ID]`s
 * must not tick. `issue` is the GitHub issue that tracks the quarantine.
 */
export function quarantine(issue: number): string {
  if (!Number.isInteger(issue) || issue < 1) {
    throw new Error('quarantine() requires a positive GitHub issue number');
  }
  return `[quarantine #${issue}]`;
}

/**
 * Gate + staging journey IDs that a J1–J13 test on staging contributes to.
 */
export const R0_JOURNEYS = [
  'I242-1',
  'I112-5',
  'I145-2',
  'I111-5',
  'I145-12',
  'G5',
] as const;

export function journey(...extra: readonly string[]): string {
  return ac(...R0_JOURNEYS, ...extra);
}
