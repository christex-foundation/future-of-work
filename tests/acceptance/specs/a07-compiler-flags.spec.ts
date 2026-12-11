// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Exit Bar A7 extra compiler flags. exactOptionalPropertyTypes is not on
// today's develop; this spec is report-only and is expected to fail until
// the tsconfig matches the agreed wording.
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '../support/fixtures';
import { ac } from '../support/ac';

const tsconfig = fs.readFileSync(
  path.join(process.cwd(), 'tsconfig.json'),
  'utf8',
);

test.describe('A7 compiler flags', { tag: ['@public'] }, () => {
  test(`${ac('A7')} TypeScript enables exactOptionalPropertyTypes, noImplicitOverride and verbatimModuleSyntax`, () => {
    expect(tsconfig).toMatch(/"strict"\s*:\s*true/);
    expect(tsconfig).toMatch(/"noUncheckedIndexedAccess"\s*:\s*true/);
    expect(tsconfig).toMatch(/"exactOptionalPropertyTypes"\s*:\s*true/);
    expect(tsconfig).toMatch(/"noImplicitOverride"\s*:\s*true/);
    expect(tsconfig).toMatch(/"verbatimModuleSyntax"\s*:\s*true/);
  });
});
