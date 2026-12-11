// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { parseAcIds } from '../../../scripts/parse-ac.ts';

export { tickableAcIds } from '../../../scripts/parse-ac.ts';

const QUARANTINE_MARKER = /\[quarantine([^\]]*)\]/g;
const QUARANTINE_ISSUE = /^ #([1-9]\d*)$/;

export interface QuarantineParse {
  readonly issue: number | undefined;
  readonly bareMarkers: readonly string[];
  readonly acIds: readonly string[];
}

/**
 * Reads `[quarantine #<issue>]` and `[AC:#<issue>/<ID>]` markers from a test title.
 * A title with a quarantine issue has no tickable criterion IDs.
 */
export function parseTitleMarkers(title: string): QuarantineParse {
  const bareMarkers: string[] = [];
  let issue: number | undefined;
  for (const match of title.matchAll(QUARANTINE_MARKER)) {
    const inner = match[1] ?? '';
    const numbered = QUARANTINE_ISSUE.exec(inner);
    if (numbered?.[1] === undefined) {
      bareMarkers.push(match[0]);
      continue;
    }
    issue = Number(numbered[1]);
  }
  return { issue, bareMarkers, acIds: parseAcIds(title) };
}

/** `[quarantine]` (or `[quarantine #]`) with no positive issue number. */
export function findBareQuarantineMarkers(text: string): readonly string[] {
  const found: string[] = [];
  for (const match of text.matchAll(QUARANTINE_MARKER)) {
    const inner = match[1] ?? '';
    if (QUARANTINE_ISSUE.exec(inner) === null) {
      found.push(match[0]);
    }
  }
  return found;
}
