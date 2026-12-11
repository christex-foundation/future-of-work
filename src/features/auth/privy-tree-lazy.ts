// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

export function loadPrivyTree(): Promise<typeof import('./privy-tree')> {
  return import('./privy-tree');
}
