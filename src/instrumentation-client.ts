// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { startAnalytics } from '@/lib/analytics';

startAnalytics();
void import('@/lib/client-error-beacon-lazy').then((mod) => {
  void mod.installClientErrorBeaconLazy();
});
