// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

/**
 * Board criterion IDs as they appear on fow-board checkbox lines
 * (`- [ ] G5`) and in scoped test titles (`[AC:#242/G5]`). A digit is
 * required so a plain word like `Set` is not treated as an ID.
 */
export const AC_ID_RE =
  /^(?=[A-Za-z0-9-]*[0-9])[A-Za-z][A-Za-z0-9]*(?:-[A-Za-z0-9]+)*$/;

const AC_ID_CAPTURE = '([A-Za-z][A-Za-z0-9]*(?:-[A-Za-z0-9]+)*)';

/** `[AC:#<issue>/<ID>]` — the only title form that can tick a box. */
const AC_SCOPED_TAG_RE = new RegExp(`\\[AC:#(\\d+)/${AC_ID_CAPTURE}\\]`, 'g');

/** Legacy `[AC:ID]` with no issue. Ignored by tick. */
const AC_BARE_TAG_RE = new RegExp(`\\[AC:${AC_ID_CAPTURE}\\]`, 'g');

export const isAcId = (value: string): boolean => AC_ID_RE.test(value);

export type AcRef = {
  readonly issue: number;
  readonly id: string;
};

/** Map / status key for one box: `"115/S4"`. */
export const acKey = (issue: number, id: string): string => `${issue}/${id}`;

const pushUnique = (ids: string[], id: string): void => {
  if (!ids.includes(id)) ids.push(id);
};

/**
 * Reads scoped `[AC:#<issue>/<ID>]` tags from a test title.
 * Bare `[AC:ID]` tags are not returned; see {@link parseUnscopedAcIds}.
 */
export const parseAcRefs = (title: string): readonly AcRef[] => {
  const refs: AcRef[] = [];
  const seen = new Set<string>();
  for (const match of title.matchAll(AC_SCOPED_TAG_RE)) {
    const issueRaw = match[1];
    const id = match[2];
    if (issueRaw === undefined || id === undefined || !isAcId(id)) continue;
    const issue = Number(issueRaw);
    if (!Number.isInteger(issue) || issue < 1) continue;
    const key = acKey(issue, id);
    if (seen.has(key)) continue;
    seen.add(key);
    refs.push({ issue, id });
  }
  return refs;
};

/**
 * Reads legacy `[AC:ID]` tags (no issue). Invalid IDs are skipped.
 * Scoped tags are stripped first so `[AC:#115/S4]` is not treated as bare.
 */
export const parseUnscopedAcIds = (title: string): readonly string[] => {
  const ids: string[] = [];
  const withoutScoped = title.replace(AC_SCOPED_TAG_RE, '');
  for (const match of withoutScoped.matchAll(AC_BARE_TAG_RE)) {
    const id = match[1];
    if (id !== undefined && isAcId(id)) pushUnique(ids, id);
  }
  return ids;
};

const formatAcRef = (ref: AcRef): string => `#${ref.issue}/${ref.id}`;

/**
 * Scoped `#<issue>/<ID>` strings from a title. Bare `[AC:ID]` is omitted.
 */
export const parseAcIds = (title: string): readonly string[] =>
  parseAcRefs(title).map(formatAcRef);

/**
 * Scoped refs the ticking job may tick from this title.
 * Any `[quarantine …]` marker, numbered or bare, yields none.
 */
export const tickableAcRefs = (title: string): readonly AcRef[] => {
  if (/\[quarantine[^\]]*\]/.test(title)) return [];
  return parseAcRefs(title);
};

/**
 * Scoped `#<issue>/<ID>` strings the ticking job may tick from this title.
 * Any `[quarantine …]` marker, numbered or bare, yields none.
 */
export const tickableAcIds = (title: string): readonly string[] =>
  tickableAcRefs(title).map(formatAcRef);

/** True when a title still uses the legacy `[AC:ID]` form. */
export const hasBareAcTag = (title: string): boolean =>
  parseUnscopedAcIds(title).length > 0;
