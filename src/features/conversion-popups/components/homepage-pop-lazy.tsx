// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import dynamic from 'next/dynamic';
import type { ComponentType } from 'react';

/**
 * Second hop so the conversion popup stays out of `/earn/all` measured total.
 * Matches wallet-drawer and submission-drawer. See ADR-0038.
 */
export const HomepagePopLazy: ComponentType = dynamic(
  () => import('./HomepagePop').then((mod) => mod.HomepagePop),
  { ssr: false },
);
