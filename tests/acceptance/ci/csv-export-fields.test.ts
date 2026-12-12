// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { describe, expect, it } from 'vitest';

import {
  BUSINESS_SUBMISSION_CSV_FIXED_HEADERS,
  csvHeaderMatchesAllowedFields,
  parseCsvHeaderCells,
} from '../support/csv-export-fields';

describe('CSV export allowed fields', () => {
  it('accepts the documented header with no eligibility columns', () => {
    expect(
      csvHeaderMatchesAllowedFields([...BUSINESS_SUBMISSION_CSV_FIXED_HEADERS]),
    ).toBe(true);
  });

  it('accepts eligibility question columns between Submission Link and Anything Else', () => {
    const header = [
      'Sr no',
      'Profile Link',
      'Name',
      'Submission Link',
      'What would you ship first?',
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
    ];
    expect(csvHeaderMatchesAllowedFields(header)).toBe(true);
  });

  it('rejects a header that drops a documented field', () => {
    const header = BUSINESS_SUBMISSION_CSV_FIXED_HEADERS.filter(
      (cell) => cell !== 'Email ID',
    );
    expect(csvHeaderMatchesAllowedFields(header)).toBe(false);
  });

  it('parses a quoted Papa header line', () => {
    const line = '"Sr no","Profile Link","Name","Submission Link"';
    expect(parseCsvHeaderCells(line)).toEqual([
      'Sr no',
      'Profile Link',
      'Name',
      'Submission Link',
    ]);
  });
});
