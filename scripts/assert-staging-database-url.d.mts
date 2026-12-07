// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
export type GuardReason =
  | 'empty-url'
  | 'empty-prefix'
  | 'untrimmed-url'
  | 'invalid-url'
  | 'bad-scheme'
  | 'host-mismatch';

export type GuardResult =
  | {
      readonly ok: true;
      readonly hostname: string;
      readonly hosts: readonly string[];
      readonly username: string;
      readonly password: string;
    }
  | {
      readonly ok: false;
      readonly reason: GuardReason;
      readonly hostname: string;
      readonly hosts: readonly string[];
      readonly username: string;
      readonly password: string;
    };

export function hostMatchesPrefix(hostname: string, prefix: string): boolean;

export function databaseUrlHosts(url: string | undefined): readonly string[];

export function assertStagingDatabaseUrl(
  url: string | undefined,
  prefix: string | undefined,
): GuardResult;
