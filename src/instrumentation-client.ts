// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { startAnalytics } from '@/lib/analytics';
import { installClientErrorBeacon } from '@/lib/client-error-beacon';

startAnalytics();
installClientErrorBeacon();
