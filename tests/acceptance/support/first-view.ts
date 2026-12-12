// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Acceptance adapter for the shared P4 first-view counter (ADR-0049).
import type { Page } from '@playwright/test';

import { measureFirstViewBytes } from '../../../scripts/perf/first-view-bytes.ts';

export type FirstViewResourceRow = {
  readonly type: string;
  readonly url: string;
  readonly encoded: number;
  readonly mime: string;
};

/**
 * Count first-view transferred bytes with the shared module.
 * Shape matches the previous CDP helper in p-first-view.spec.ts.
 */
export async function captureFirstView(
  page: Page,
  path: string,
): Promise<readonly FirstViewResourceRow[]> {
  const measurement = await measureFirstViewBytes(page, path);
  return measurement.resources.map((item) => ({
    type: item.cdpType,
    url: item.url,
    encoded: item.transferredBytes,
    mime: item.mime,
  }));
}
