// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { FullResult, Reporter, TestCase } from '@playwright/test/reporter';

import { parseTitleMarkers } from './quarantine';

/**
 * Fails the run when a title uses `[quarantine]` without `#<issue>`.
 * JSON and JUnit already keep the marker in the full title; this reporter
 * does not strip `[AC:ID]` from output. The ticking job must ignore those
 * IDs when the title also carries `[quarantine #<issue>]`.
 */
export default class QuarantineReporter implements Reporter {
  private readonly bare: string[] = [];

  onTestEnd(test: TestCase): void {
    const title = test.titlePath().join(' ');
    const parsed = parseTitleMarkers(title);
    if (parsed.bareMarkers.length > 0) {
      this.bare.push(title);
    }
  }

  async onEnd(): Promise<{ status?: FullResult['status'] } | undefined> {
    if (this.bare.length === 0) {
      return undefined;
    }
    process.stderr.write(
      `quarantine marker is missing an issue number:\n${this.bare.join('\n')}\n`,
    );
    return { status: 'failed' };
  }
}
