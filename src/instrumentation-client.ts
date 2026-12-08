// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { startAnalytics } from '@/lib/analytics';

startAnalytics();

/**
 * Load after `window` `load` so the beacon is deferred JS, not eager
 * (ADR-0038). Errors before `load` are not reported.
 */
const startClientErrorBeacon = (): void => {
  void import('@/lib/client-error-beacon').then((mod) => {
    mod.installClientErrorBeacon();
  });
};

if (typeof window !== 'undefined') {
  if (document.readyState === 'complete') {
    startClientErrorBeacon();
  } else {
    window.addEventListener('load', startClientErrorBeacon, { once: true });
  }
}
