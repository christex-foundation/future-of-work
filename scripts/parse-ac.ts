// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

/**
 * Board criterion IDs as they appear in `[AC:<ID>]` test titles and on
 * fow-board checkbox lines: `G5`, `I242-1`, `OFL-01a`. A digit is required
 * so a plain word like `Set` is not treated as an ID.
 */
export const AC_ID_RE =
  /^(?=[A-Za-z0-9-]*[0-9])[A-Za-z][A-Za-z0-9]*(?:-[A-Za-z0-9]+)*$/;

const AC_TAG_RE = /\[AC:([A-Za-z][A-Za-z0-9]*(?:-[A-Za-z0-9]+)*)\]/g;

export const isAcId = (value: string): boolean => AC_ID_RE.test(value);

/**
 * Reads `[AC:ID]` tags from a test title. Invalid IDs are skipped.
 */
export const parseAcIds = (title: string): readonly string[] => {
  const ids: string[] = [];
  for (const match of title.matchAll(AC_TAG_RE)) {
    const id = match[1];
    if (id !== undefined && isAcId(id)) ids.push(id);
  }
  return ids;
};

/**
 * Criterion IDs the ticking job may tick from this title.
 * Any `[quarantine …]` marker, numbered or bare, yields no IDs.
 */
export const tickableAcIds = (title: string): readonly string[] => {
  if (/\[quarantine[^\]]*\]/.test(title)) return [];
  return parseAcIds(title);
};
