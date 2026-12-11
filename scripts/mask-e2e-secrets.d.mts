// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
export const E2E_SECRET_NAMES: readonly string[];
export function secretMaskForms(value: string): string[];
export function maskE2eSecrets(
  env: NodeJS.ProcessEnv | Readonly<Record<string, string | undefined>>,
): string[];
