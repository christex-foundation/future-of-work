// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
//
// Fields a business may see on a listing CSV export. There is no docs/
// list: these keys are the row object in
// src/pages/api/sponsor-dashboard/submission/export.ts. Eligibility
// question columns may appear between Submission Link and Anything Else.

export const BUSINESS_SUBMISSION_CSV_FIXED_HEADERS = [
  'Sr no',
  'Profile Link',
  'Name',
  'Submission Link',
  'Anything Else',
  'Ask',
  'Tweet Link',
  'Email ID',
  'User Twitter',
  'User Telegram',
  'User Wallet',
  'User Location',
  'Label',
  'Winner Position',
  'Account Age',
  'Notes',
] as const;

const PREFIX = ['Sr no', 'Profile Link', 'Name', 'Submission Link'] as const;
const SUFFIX = [
  'Anything Else',
  'Ask',
  'Tweet Link',
  'Email ID',
  'User Twitter',
  'User Telegram',
  'User Wallet',
  'User Location',
  'Label',
  'Winner Position',
  'Account Age',
  'Notes',
] as const;

/**
 * True when `header` is the documented column list, optionally with
 * eligibility question names between Submission Link and Anything Else.
 */
export function csvHeaderMatchesAllowedFields(
  header: readonly string[],
): boolean {
  if (header.length < PREFIX.length + SUFFIX.length) {
    return false;
  }
  for (let i = 0; i < PREFIX.length; i += 1) {
    if (header[i] !== PREFIX[i]) {
      return false;
    }
  }
  const suffixStart = header.length - SUFFIX.length;
  for (let i = 0; i < SUFFIX.length; i += 1) {
    if (header[suffixStart + i] !== SUFFIX[i]) {
      return false;
    }
  }
  return true;
}

export function parseCsvHeaderCells(headerLine: string): readonly string[] {
  return headerLine
    .split(',')
    .map((cell) => cell.trim().replace(/^"|"$/g, '').replace(/""/g, '"'));
}
