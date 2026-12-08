// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import dynamic from 'next/dynamic';

export const WalletDrawerLazy = dynamic(
  () => import('./WalletDrawer').then((mod) => mod.WalletDrawer),
  { ssr: false },
);
