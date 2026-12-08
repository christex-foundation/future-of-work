// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { isProduction } from './env';

export const FLAG_NAMES = [
  'FEATURE_LEARN',
  'FEATURE_JOBS_V2',
  'FEATURE_REPORTING',
] as const;

export type FlagName = (typeof FLAG_NAMES)[number];

export type FeatureFlags = {
  readonly FEATURE_LEARN: boolean;
  readonly FEATURE_JOBS_V2: boolean;
  readonly FEATURE_REPORTING: boolean;
};

function envFlagOn(name: FlagName): boolean {
  return process.env[name] === 'true';
}

/**
 * Production is always off. Other environments are on only when the env var is exactly `true`.
 */
export function isFlagEnabled(name: FlagName): boolean {
  if (isProduction()) {
    return false;
  }
  return envFlagOn(name);
}

export function flags(): FeatureFlags {
  return {
    FEATURE_LEARN: isFlagEnabled('FEATURE_LEARN'),
    FEATURE_JOBS_V2: isFlagEnabled('FEATURE_JOBS_V2'),
    FEATURE_REPORTING: isFlagEnabled('FEATURE_REPORTING'),
  };
}
