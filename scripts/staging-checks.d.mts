// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
export type CheckStatus = 'pass' | 'fail' | 'skip';

export type CheckResult = {
  readonly name: string;
  readonly status: CheckStatus;
  readonly detail: string;
};

export type EnvSlot = 'development' | 'staging' | 'preview' | 'production';
export type EnvClass = 'secret' | 'public';
export type EnvNeed = 'required' | 'optional' | 'forbidden';

export type EnvRow = {
  readonly name: string;
  readonly class: EnvClass;
  readonly need: EnvNeed;
};

export type EnvDiff = {
  readonly missing: readonly string[];
  readonly extra: readonly string[];
  readonly forbidden: readonly string[];
};

export type HttpSample = {
  readonly status: number;
  readonly headers: Headers;
  readonly text: string;
};

export type ScanCount = {
  readonly table: string;
  readonly kind: 'present' | 'violation';
  readonly count: number;
};

export function redactText(text: string): string;
export function clampRemoteText(text: string): string;
export function assertScanDatabaseUrl(
  url: string,
  prefix: string | undefined,
): { readonly ok: true } | { readonly ok: false; readonly reason: string };
export function parseNamedOrigin(
  raw: string | undefined,
  name: string,
):
  | { readonly ok: true; readonly origin: string }
  | { readonly ok: false; readonly reason: string };
export function parseStagingOrigin(
  raw: string | undefined,
):
  | { readonly ok: true; readonly origin: string }
  | { readonly ok: false; readonly reason: string };
export function isAllowedProtectionBypassHost(
  hostname: string,
  productionHosts: readonly string[],
  stagingHosts: readonly string[],
): boolean;
export function joinOriginPath(origin: string, requestPath: string): string;
export function parseEnvExampleNames(text: string): string[];
export function parseNameList(
  text: string,
):
  | { readonly ok: true; readonly names: string[] }
  | { readonly ok: false; readonly reason: string };
export function envRowsForSlot(slot: EnvSlot): readonly EnvRow[];
export function inventoryNames(): readonly string[];
export function diffEnvMatrix(
  rows: readonly EnvRow[],
  present: readonly string[],
): EnvDiff;
export function formatEnvMatrix(
  slot: EnvSlot,
  source: 'vercel' | 'github',
  present: readonly string[] | undefined,
): string;
export function evaluateEnvExample(exampleText: string): CheckResult;
export const SMOKE_PATHS: readonly string[];
export function evaluateSmoke(
  samples: Readonly<Record<string, HttpSample>>,
): readonly CheckResult[];
export function extractHomeImageHref(html: string): string | undefined;
export function evaluateListing(sample: HttpSample | undefined): CheckResult;
export function evaluateImage(sample: HttpSample | undefined): CheckResult;
export const HEADER_PATHS: readonly string[];
export function evaluateHeaders(
  samples: Readonly<Record<string, HttpSample>>,
): readonly CheckResult[];
export function evaluateNoindexGate(sample: HttpSample): CheckResult;
export function evaluateBurst(
  statuses: readonly number[],
  expected?: number,
): CheckResult;
export function evaluateForgedBurst(
  statuses: readonly number[],
  expected?: number,
): CheckResult;
export function vercelCacheControl(vercelJson: unknown, source: string): string;
export function cacheControlTokens(value: string): readonly string[];
export function extractNextStaticPath(html: string): string | undefined;
export function extractOgImageHref(html: string): string | undefined;
export function evaluateCacheSample(
  name: string,
  sample: HttpSample | undefined,
  spec: {
    readonly tokens: readonly string[];
    readonly longLived: boolean;
    readonly encoding: boolean;
    readonly ok: string;
  },
): CheckResult;
export function matchesSqlLike(value: unknown, pattern: unknown): boolean;
export function isAllowedSyntheticEmail(email: unknown): boolean;
export function isAllowedSyntheticUser(row: {
  readonly email: string | null | undefined;
  readonly username: string | null | undefined;
}): boolean;
export function isAllowedSyntheticBounty(row: {
  readonly slug: string | null | undefined;
  readonly sponsorSlug: string | null | undefined;
}): boolean;
export const SCAN_RULES: readonly (readonly [
  string,
  'present' | 'violation',
  string,
])[];
export function countScanViolations(client: {
  query(
    sql: string,
  ): Promise<{ readonly rows: readonly Record<string, unknown>[] }>;
}): Promise<ScanCount[]>;
export function evaluateScan(rows: readonly ScanCount[]): CheckResult;
export function formatCheckReport(results: readonly CheckResult[]): string;
export function exitCodeFor(results: readonly CheckResult[]): number;
