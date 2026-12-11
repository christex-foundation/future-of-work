// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);

interface BudgetsFile {
  readonly eagerBytes: number;
  readonly totalBytes: number;
  readonly routes: Readonly<Record<string, object>>;
  readonly exceptions: readonly { readonly route: string }[];
}

describe('budgets.json FEATURE_LEARN', () => {
  it('[AC:I236-8] FEATURE_LEARN is in budgets.json', (): void => {
    const text = readFileSync(path.join(root, 'budgets.json'), 'utf8');
    const budgets = JSON.parse(text) as BudgetsFile;
    expect(text).toMatch(/\/learn/);
    expect(budgets.routes['/learn']).toEqual({});
    expect(budgets.exceptions.some((item) => item.route === '/learn')).toBe(
      false,
    );
    expect(budgets.eagerBytes).toBe(204800);
    expect(budgets.totalBytes).toBe(512000);
  });
});
