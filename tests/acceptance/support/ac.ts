// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { isAcId } from '../../../scripts/parse-ac.ts';
import { AC_ISSUE_BY_ID } from './ac-issue-map.ts';

const SCOPED_AC_ARG_RE = /^#([1-9]\d*)\/(.+)$/;

/**
 * Title prefix CI later parses to map a test to board criteria.
 * Unique IDs emit `[AC:#<issue>/<ID>]`. Duplicate or missing IDs stay
 * `[AC:ID]` until QA maps them with an issue-scoped argument.
 * Example: `[AC:#121/G2][AC:#120/S7] security headers are present`.
 *
 * Pass `'G5'` for a unique board ID, or `'#115/S4'` to pin a duplicate
 * ID to one issue.
 */
export function ac(...ids: readonly string[]): string {
  return ids
    .map((id) => {
      if (id.startsWith('#')) {
        const scoped = SCOPED_AC_ARG_RE.exec(id);
        const issueRaw = scoped?.[1];
        const acId = scoped?.[2];
        if (
          scoped === null ||
          issueRaw === undefined ||
          acId === undefined ||
          !isAcId(acId)
        ) {
          throw new Error(`ac() invalid issue-scoped id: ${id}`);
        }
        return `[AC:#${issueRaw}/${acId}]`;
      }
      const issue = AC_ISSUE_BY_ID[id];
      return issue === undefined ? `[AC:${id}]` : `[AC:#${issue}/${id}]`;
    })
    .join('');
}

/**
 * Title marker for a test that still runs and reports, but whose `[AC:…]`s
 * must not tick. `issue` is the GitHub issue that tracks the quarantine.
 */
export function quarantine(issue: number): string {
  if (!Number.isInteger(issue) || issue < 1) {
    throw new Error('quarantine() requires a positive GitHub issue number');
  }
  return `[quarantine #${issue}]`;
}

/**
 * #242 per-journey boxes. journey(0) is I242-4 (J13 payment stays in-app).
 * J1 is I242-5 … J13 is I242-17.
 * J8 / I242-12 is not in R0 and is not a journey() stamp.
 * I242-18 is privacy across the run, not a single J-number.
 * I242-19 is the J11 delivery webhook, not a journey() stamp.
 */
export const JOURNEY_BOX = {
  0: 'I242-4',
  1: 'I242-5',
  2: 'I242-6',
  3: 'I242-7',
  4: 'I242-8',
  5: 'I242-9',
  6: 'I242-10',
  7: 'I242-11',
  9: 'I242-13',
  10: 'I242-14',
  11: 'I242-15',
  12: 'I242-16',
  13: 'I242-17',
} as const;

export type JourneyNumber = keyof typeof JOURNEY_BOX;

/**
 * Title prefix for one J1–J13 staging journey. Emits `[AC:#242/I242-N]`
 * for that journey's box. `journey(0)` is I242-4. Extra unique IDs may
 * be appended. I242-1 and G5 are roll-ups of every journey and are not
 * stamped here.
 */
export function journey(n: JourneyNumber, ...extra: readonly string[]): string {
  const box = JOURNEY_BOX[n];
  if (box === undefined) {
    throw new Error(`journey() unknown journey number: ${String(n)}`);
  }
  return ac(`#242/${box}`, ...extra);
}
