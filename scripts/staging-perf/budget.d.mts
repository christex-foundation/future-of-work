// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
export const JOB_DETAIL: 'job-detail';

export type ByteLimits = {
  readonly critical: number;
  readonly html: number;
  readonly css: number;
  readonly fonts: number;
  readonly nav: number;
};

export type TimeLimits = {
  readonly ttfbMs: number;
  readonly apiP95Ms: number;
};

export type Slow4gScores = {
  readonly lcp: number;
  readonly cls: number;
  readonly tbt: number;
  readonly serverResponse: number;
};

export type J26Scores = {
  readonly lcp: number;
  readonly interactive: number;
};

export type NetworkThrottle = {
  readonly rttMs: number;
  readonly throughputKbps: number;
  readonly uploadThroughputKbps: number;
  readonly cpu: number;
};

export type PlaywrightThrottle = {
  readonly downloadBps: number;
  readonly uploadBps: number;
  readonly latencyMs: number;
  readonly cpu: number;
};

export type BudgetTable = {
  readonly routes: {
    readonly firstView: readonly string[];
    readonly p15: readonly string[];
    readonly slow4g: readonly string[];
    readonly j26: readonly string[];
    readonly p8From: string;
  };
  readonly bytes: ByteLimits;
  readonly times: TimeLimits;
  readonly throttle: {
    readonly latencyFactor: number;
    readonly slow4g: NetworkThrottle;
    readonly j26: NetworkThrottle;
    readonly playwright: PlaywrightThrottle;
  };
  readonly scores: {
    readonly slow4g: Slow4gScores;
    readonly j26: J26Scores;
  };
  readonly origins: { readonly max: number };
  readonly listingHrefRe: RegExp;
};

export const TABLE: BudgetTable;

export type BudgetLimits = {
  readonly bytes: ByteLimits;
  readonly times: TimeLimits;
  readonly slow4g: Slow4gScores;
  readonly j26: J26Scores;
};

export function limits(impossible: boolean): BudgetLimits;

export function resolvePath(token: string, jobDetailPath: string): string;

export function findJobDetailPath(
  html: string,
):
  | { readonly ok: true; readonly path: string }
  | { readonly ok: false; readonly reason: string };

export type Resource = {
  readonly url: string;
  readonly type?: string;
  readonly mime?: string;
  readonly transferSize?: number;
  readonly startedBeforeLoad?: boolean;
  readonly responseBeforeLoad?: boolean;
  readonly afterMark?: boolean;
  readonly modulepreload?: boolean;
};

export type ResourceKind =
  | 'html'
  | 'css'
  | 'font'
  | 'js'
  | 'image'
  | 'media'
  | 'other';

export function isWoff2Font(resource: Resource): boolean;
export function isApiUrl(url: string): boolean;
export function resourceKind(resource: Resource): ResourceKind;
export function isCritical(resource: Resource): boolean;

export type KindBuckets = {
  readonly html: number;
  readonly css: number;
  readonly fonts: number;
  readonly js: number;
  readonly image: number;
  readonly media: number;
  readonly other: number;
  readonly critical: number;
};

export function sumByKind(resources: readonly Resource[]): {
  readonly buckets: KindBuckets;
  readonly fontFails: number;
};

export function assertFirstView(
  resources: readonly Resource[],
  byteLimits: ByteLimits,
): {
  readonly buckets: KindBuckets;
  readonly misses: readonly string[];
};

export function assertNav(
  resources: readonly Resource[],
  limit: number,
): {
  readonly bytes: number;
  readonly misses: readonly string[];
};

export function percentile(values: readonly number[], p: number): number;
export function assertTtfb(ttfbMs: number, limit: number): readonly string[];
export function assertApiP95(
  durations: readonly number[],
  limit: number,
): {
  readonly apiP95Ms: number;
  readonly misses: readonly string[];
};

export function isCloudinaryHost(host: string): boolean;
export function isAllowedAssetHost(host: string, stagingHost: string): boolean;
export function originHosts(urls: readonly string[]): string[];
export function displayOrigins(
  hosts: readonly string[],
  stagingHost: string,
): string[];
export function assertOrigins(
  hosts: readonly string[],
  stagingHost: string,
  max?: number,
): readonly string[];
export function redactOrigin(text: string, origin: string): string;

export type LhciProfile = 'slow4g' | 'j26';

export function lhciThrottling(profile: LhciProfile): {
  readonly rttMs: number;
  readonly throughputKbps: number;
  readonly requestLatencyMs: number;
  readonly downloadThroughputKbps: number;
  readonly uploadThroughputKbps: number;
  readonly cpuSlowdownMultiplier: number;
};

export type LhciAssertion = readonly [
  string,
  {
    readonly maxNumericValue: number;
    readonly aggregationMethod: string;
  },
];

export function lhciAssertions(
  profile: 'slow4g',
  impossible: boolean,
): {
  readonly 'largest-contentful-paint': LhciAssertion;
  readonly 'cumulative-layout-shift': LhciAssertion;
  readonly 'total-blocking-time': LhciAssertion;
  readonly 'server-response-time': LhciAssertion;
};
export function lhciAssertions(
  profile: 'j26',
  impossible: boolean,
): {
  readonly 'largest-contentful-paint': LhciAssertion;
  readonly interactive: LhciAssertion;
};
export function lhciAssertions(
  profile: LhciProfile,
  impossible: boolean,
): Readonly<Record<string, LhciAssertion>>;

export function shouldMeasure(
  eventName: string,
  state: string,
  environment: string,
  ref: string,
): boolean;

export type AggregateInput = {
  readonly eventName: string;
  readonly state: string;
  readonly environment: string;
  readonly deployRef: string;
  readonly lighthouse: string;
  readonly playwright: string;
};

export function evaluateAggregate(input: AggregateInput): {
  readonly ok: boolean;
  readonly skip: boolean;
  readonly reason: string;
};
