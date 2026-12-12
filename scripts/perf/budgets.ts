// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// budgets.json for the first-view byte checker (ADR-0049).
import { P4_CEILINGS } from './first-view-bytes.ts';

/** Slack on the global 225,280 cap only. Ratchet caps already include measured spread. */
export const JITTER_TOLERANCE_BYTES = 1024;

export class BudgetsParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BudgetsParseError';
  }
}

export type Ratchet = {
  readonly route: string;
  readonly totalBytes: number;
  readonly owner: string;
  readonly targetBytes: number;
  readonly comment: string;
  readonly runs: readonly number[];
};

export type RouteEntry = {
  readonly route: string;
  readonly path: string;
  readonly optional: boolean;
};

export type BudgetsFile = {
  readonly mode: 'report' | 'enforce';
  readonly totalBytes: number;
  readonly htmlBytes: number;
  readonly cssBytes: number;
  readonly fontBytes: number;
  readonly forbiddenModules: readonly string[];
  readonly routes: readonly RouteEntry[];
  readonly routeByKey: Readonly<Record<string, RouteEntry>>;
  readonly exceptions: readonly Ratchet[];
  readonly precacheGzipBytes: number | undefined;
};

export const normRoute = (route: string): string => {
  if (route === '') return '';
  if (route === '/') return '/';
  let value = route.replace(/\/+$/, '');
  if (value.endsWith('/page')) value = value.slice(0, -5) || value;
  return value.startsWith('/') ? value : `/${value}`;
};

export const exceedsCap = (
  bytes: number,
  cap: number,
  jitter: number = JITTER_TOLERANCE_BYTES,
): boolean => bytes > cap + jitter;

export const lookupRatchet = (
  exceptions: readonly Ratchet[],
  route: string,
): Ratchet | undefined => exceptions.find((item) => item.route === route);

export const totalCapForRoute = (budgets: BudgetsFile, route: string): number =>
  lookupRatchet(budgets.exceptions, route)?.totalBytes ?? budgets.totalBytes;

export type RouteBudgetVerdict = {
  readonly issues: readonly string[];
  readonly fail: boolean;
  readonly cap: number;
  readonly hasRatchet: boolean;
};

/**
 * CI total check. HTML/CSS/font ceilings stay on evaluateP4 / acceptance.
 * A 404 on an optional route (FEATURE_LEARN) is skipped, not excepted.
 */
export const evaluateRouteBudget = (input: {
  readonly route: string;
  readonly total: number;
  readonly httpStatus: number | undefined;
  readonly optional: boolean;
  readonly cap: number;
  readonly globalCap: number;
  readonly jitter: number;
  readonly hasRatchet: boolean;
}): RouteBudgetVerdict => {
  if (
    input.optional &&
    (input.httpStatus === 404 ||
      input.httpStatus === 401 ||
      input.httpStatus === 403)
  ) {
    return {
      issues: ['skipped-not-found'],
      fail: false,
      cap: input.cap,
      hasRatchet: input.hasRatchet,
    };
  }
  const issues: string[] = [];
  if (exceedsCap(input.total, input.cap, input.jitter)) {
    issues.push(input.hasRatchet ? 'over-total-cap' : 'over-total');
  } else if (input.hasRatchet && input.total <= input.globalCap) {
    issues.push('stale-exception');
  }
  return {
    issues,
    fail: issues.length > 0,
    cap: input.cap,
    hasRatchet: input.hasRatchet,
  };
};

const fail = (message: string): never => {
  throw new BudgetsParseError(message);
};

const asRecord = (value: unknown, message: string): Record<string, unknown> => {
  if (!isRecord(value)) fail(message);
  return value as Record<string, unknown>;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const positiveInt = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value > 0;

/**
 * Parse and validate `budgets.json`. Rejects the old eager-JS / total-JS keys.
 */
export const parseBudgetsFile = (
  raw: unknown,
  modeOverride: string = '',
): BudgetsFile => {
  const data = asRecord(raw, 'budgets.json is not an object');
  if ('eagerBytes' in data || 'eagerWarnBytes' in data) {
    fail(
      'budgets.json must not set eagerBytes or eagerWarnBytes; P4 has no JS cap',
    );
  }
  const mode = modeOverride || data.mode;
  if (mode !== 'report' && mode !== 'enforce') {
    fail('budgets.json mode must be report or enforce');
  }
  if (!positiveInt(data.totalBytes)) {
    fail('budgets.json totalBytes must be a positive integer');
  }
  if (data.totalBytes !== P4_CEILINGS.total) {
    fail(
      `budgets.json totalBytes must equal the P4 total ${P4_CEILINGS.total}`,
    );
  }
  if (!positiveInt(data.htmlBytes) || data.htmlBytes !== P4_CEILINGS.html) {
    fail(`budgets.json htmlBytes must equal ${P4_CEILINGS.html}`);
  }
  if (!positiveInt(data.cssBytes) || data.cssBytes !== P4_CEILINGS.css) {
    fail(`budgets.json cssBytes must equal ${P4_CEILINGS.css}`);
  }
  if (!positiveInt(data.fontBytes) || data.fontBytes !== P4_CEILINGS.font) {
    fail(`budgets.json fontBytes must equal ${P4_CEILINGS.font}`);
  }
  if (
    !Array.isArray(data.forbiddenModules) ||
    data.forbiddenModules.some(
      (item: unknown) => typeof item !== 'string' || !item,
    )
  ) {
    fail('budgets.json forbiddenModules must be a string array');
  }
  const routesRaw = asRecord(
    data.routes,
    'budgets.json routes must be an object',
  );
  const routes: RouteEntry[] = [];
  const routeByKey: Record<string, RouteEntry> = {};
  for (const [key, value] of Object.entries(routesRaw)) {
    const route = normRoute(key);
    if (!route) fail('budgets.json routes has an empty key');
    if (routeByKey[route] !== undefined) {
      fail(`budgets.json routes duplicate ${route}`);
    }
    const row = isRecord(value) ? value : {};
    if ('eagerBytes' in row || 'totalBytes' in row) {
      fail(
        `budgets.json routes ${route} must not set eagerBytes or totalBytes; use exceptions for a ratchet`,
      );
    }
    const pathValue = row.path;
    const path =
      typeof pathValue === 'string' && pathValue.trim() !== ''
        ? pathValue.trim()
        : route;
    const optional = row.optional === true;
    const entry = { route, path, optional };
    routes.push(entry);
    routeByKey[route] = entry;
  }
  if (routes.length === 0) fail('budgets.json routes must not be empty');
  const exceptions: Ratchet[] = [];
  const exceptionSeen = new Set<string>();
  const exceptionList: unknown[] = (() => {
    if (data.exceptions === undefined) return [];
    if (!Array.isArray(data.exceptions)) {
      fail('budgets.json exceptions must be an array');
    }
    return data.exceptions as unknown[];
  })();
  for (const rawItem of exceptionList) {
    const item = asRecord(
      rawItem,
      'budgets.json exceptions entries must be objects',
    );
    if ('eagerBytes' in item) {
      fail('budgets.json exceptions must not set eagerBytes; P4 has no JS cap');
    }
    const route = typeof item.route === 'string' ? normRoute(item.route) : '';
    if (!route) fail('budgets.json exceptions entry needs a route');
    if (exceptionSeen.has(route)) {
      fail(`budgets.json exceptions duplicate route ${route}`);
    }
    exceptionSeen.add(route);
    if (routeByKey[route] === undefined) {
      fail(`budgets.json exceptions ${route} is not in routes`);
    }
    if (!positiveInt(item.totalBytes)) {
      fail(
        `budgets.json exceptions ${route} totalBytes must be a positive integer`,
      );
    }
    if (typeof item.owner !== 'string' || item.owner.trim() === '') {
      fail(`budgets.json exceptions ${route} owner must be a non-empty string`);
    }
    if (!positiveInt(item.targetBytes)) {
      fail(
        `budgets.json exceptions ${route} targetBytes must be a positive integer`,
      );
    }
    if (item.targetBytes !== data.totalBytes) {
      fail(
        `budgets.json exceptions ${route} targetBytes must equal the P4 total ${data.totalBytes}`,
      );
    }
    const comment =
      typeof item._comment === 'string' ? item._comment.trim() : '';
    if ((item.totalBytes as number) <= (data.totalBytes as number)) {
      fail(
        `budgets.json exceptions ${route} meets the global budget; remove it`,
      );
    }
    if (
      !Array.isArray(item.runs) ||
      item.runs.length !== 5 ||
      item.runs.some((value) => !positiveInt(value))
    ) {
      fail(
        `budgets.json exceptions ${route} runs must be five positive integers`,
      );
    }
    const runs = item.runs as number[];
    const runMin = Math.min(...runs);
    const runMax = Math.max(...runs);
    const fromRuns = runMax + (runMax - runMin);
    if (item.totalBytes !== fromRuns) {
      fail(
        `budgets.json exceptions ${route} totalBytes must equal max(runs)+(max-min) (${fromRuns})`,
      );
    }
    exceptions.push({
      route,
      totalBytes: item.totalBytes as number,
      owner: (item.owner as string).trim(),
      targetBytes: item.targetBytes as number,
      comment,
      runs,
    });
  }
  let precacheGzipBytes: number | undefined;
  if (data.precacheGzipBytes !== undefined) {
    if (!positiveInt(data.precacheGzipBytes)) {
      fail('budgets.json precacheGzipBytes must be a positive integer');
    }
    precacheGzipBytes = data.precacheGzipBytes as number;
  }
  return {
    mode: mode as 'report' | 'enforce',
    totalBytes: data.totalBytes as number,
    htmlBytes: data.htmlBytes as number,
    cssBytes: data.cssBytes as number,
    fontBytes: data.fontBytes as number,
    forbiddenModules: data.forbiddenModules as readonly string[],
    routes,
    routeByKey,
    exceptions,
    precacheGzipBytes,
  };
};
