// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { AnalyticsClient } from './analytics';

export function loadAnalyticsClient(): Promise<AnalyticsClient> {
  return import('./analytics-client').then((mod) => mod.initPosthog());
}
