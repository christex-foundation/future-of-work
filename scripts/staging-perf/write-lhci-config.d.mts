// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { LhciProfile } from './budget.mjs';

export function headersFor(hostname: string): Readonly<Record<string, string>>;
export function redactOutput(text: string, origin: string): string;

export type LhciConfigOptions = {
  readonly origin: string;
  readonly paths: readonly string[];
  readonly profile: LhciProfile;
  readonly extraHeaders: Readonly<Record<string, string>>;
  readonly outputDir: string;
  readonly impossible: boolean;
};

export type LhciConfig = {
  readonly ci: {
    readonly collect: {
      readonly numberOfRuns: number;
      readonly url: readonly string[];
      readonly settings: {
        readonly formFactor: string;
        readonly extraHeaders?: Readonly<Record<string, string>>;
      };
    };
    readonly upload: {
      readonly target: string;
      readonly outputDir: string;
    };
  };
};

export function buildLhciConfig(options: LhciConfigOptions): LhciConfig;

export function gateAndDiscover(
  origin: string,
): Promise<
  | { readonly ok: true; readonly path: string }
  | { readonly ok: false; readonly reason: string }
>;
