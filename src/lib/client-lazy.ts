// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

import type { AnalyticsClient } from './analytics';
import type { ClientErrorKind } from './client-error-report';

export async function initPosthog(): Promise<AnalyticsClient> {
  const { initPosthog: init } = await import('./analytics-client');
  return init();
}

export function reportClientError(
  kind: ClientErrorKind,
  reason: unknown,
): void {
  void import('./client-error-beacon-send')
    .then((mod) => {
      mod.postClientError(kind, reason);
    })
    .catch(() => undefined);
}
