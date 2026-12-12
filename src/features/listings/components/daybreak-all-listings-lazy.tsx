// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import dynamic from 'next/dynamic';
import type { ComponentType } from 'react';

import type { DaybreakAllListingsProps } from './DaybreakAllListings';

/**
 * Second hop so the board stays out of `/earn/all` measured total.
 * SSR stays on. See ADR-0038.
 */
export const DaybreakAllListingsLazy: ComponentType<DaybreakAllListingsProps> =
  dynamic(() =>
    import('./DaybreakAllListings').then((mod) => mod.DaybreakAllListings),
  );
