#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// CLI: measure P4 first-view bytes against a running production server.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

import type {
  FirstViewMeasurement,
  FirstViewResource,
} from './first-view-bytes.ts';
import {
  FIRST_VIEW_SETTLE_MS,
  P4_CEILINGS,
  bytesByLoadType,
  measureFirstViewBytes,
  topResources,
} from './first-view-bytes.ts';

const DEFAULT_ROUTES = [
  '/',
  '/earn/all',
  '/earn/listing/qa-open-bounty',
  '/earn/signin',
] as const;

const arg = (flag: string, fallback: string): string => {
  const i = process.argv.indexOf(flag);
  const value = i > 0 ? process.argv[i + 1] : undefined;
  return value !== undefined && !value.startsWith('--') ? value : fallback;
};

const flag = (name: string): boolean => process.argv.includes(name);

const positionalRoutes = (): readonly string[] => {
  const out: string[] = [];
  for (let i = 2; i < process.argv.length; i += 1) {
    const value = process.argv[i];
    if (value === undefined) continue;
    if (value.startsWith('--')) {
      const next = process.argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) i += 1;
      continue;
    }
    out.push(value);
  }
  return out;
};

const joinUrl = (base: string, route: string): string => {
  if (/^https?:\/\//i.test(route)) return route;
  const origin = base.replace(/\/+$/, '');
  if (route === '/') return `${origin}/`;
  return `${origin}${route.startsWith('/') ? route : `/${route}`}`;
};

const displayUrl = (url: string): string => {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    if (host.endsWith('.vercel.app')) {
      return `${parsed.pathname}${parsed.search ? '?…' : ''}`;
    }
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return url;
  }
};

const fmt = (bytes: number): string => {
  const kib = bytes / 1024;
  return `${bytes} B (${kib.toFixed(1)} KiB)`;
};

const mark = (ok: boolean): string => (ok ? 'ok' : 'OVER');

const printResource = (item: FirstViewResource, index: number): string =>
  `  ${String(index + 1).padStart(2, ' ')}. ${item.transferredBytes
    .toString()
    .padStart(
      7,
      ' ',
    )} B  ${item.category.padEnd(6, ' ')}  ${item.loadType.padEnd(12, ' ')}  ${displayUrl(item.url)}`;

const printMeasurement = (
  route: string,
  measurement: FirstViewMeasurement,
  topN: number,
): string => {
  const { buckets, total, transferred, verdict, httpStatus } = measurement;
  const lines = [
    `## ${route}  HTTP ${httpStatus ?? '?'}  ${verdict.pass ? 'PASS' : 'FAIL'}`,
    `total (html+js+css+font+image)  ${fmt(total)}  cap ${fmt(P4_CEILINGS.total)}  ${mark(verdict.totalOk)}`,
    `html   ${fmt(buckets.html)}  cap ${fmt(P4_CEILINGS.html)}  ${mark(verdict.htmlOk)}`,
    `js     ${fmt(buckets.js)}  (no P4 cap)`,
    `css    ${fmt(buckets.css)}  cap ${fmt(P4_CEILINGS.css)}  ${mark(verdict.cssOk)}`,
    `font   ${fmt(buckets.font)}  cap ${fmt(P4_CEILINGS.font)}  ${mark(verdict.fontOk)}`,
    `image  ${fmt(buckets.image)}`,
    `other  ${fmt(buckets.other)}  (not in P4 total; all-transferred ${fmt(transferred)})`,
  ];
  if (verdict.failures.length > 0) {
    lines.push(`failures: ${verdict.failures.join('; ')}`);
  }
  const byLoad = bytesByLoadType(measurement.resources);
  lines.push(
    `load types  script-tag ${fmt(byLoad['script-tag'])}  on-mount ${fmt(byLoad['on-mount'])}  preload ${fmt(byLoad.preload)}  prefetch ${fmt(byLoad.prefetch)}  parser ${fmt(byLoad.parser)}  third-party ${fmt(byLoad['third-party'])}  other ${fmt(byLoad.other)}`,
  );
  const top = topResources(measurement.resources, topN);
  lines.push(`top ${top.length} resources:`);
  for (const [index, item] of top.entries()) {
    lines.push(printResource(item, index));
  }
  return lines.join('\n');
};

const invokedAsCli = (): boolean => {
  const entry = process.argv[1];
  if (entry === undefined) return false;
  return path.resolve(entry) === fileURLToPath(import.meta.url);
};

const run = async (): Promise<void> => {
  const baseUrl = arg('--base-url', '');
  if (baseUrl === '') {
    process.stderr.write(
      'usage: measure-first-view.ts --base-url http://127.0.0.1:3000 [routes…]\n',
    );
    process.exit(2);
  }
  const asJson = flag('--json');
  const topN = Number.parseInt(arg('--top', '10'), 10);
  const limit = Number.isFinite(topN) && topN > 0 ? topN : 10;
  const routes = positionalRoutes();
  const targets = routes.length > 0 ? routes : DEFAULT_ROUTES;
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const rows: {
    readonly route: string;
    readonly measurement: FirstViewMeasurement;
  }[] = [];
  let failed = false;
  try {
    for (const route of targets) {
      const context = await browser.newContext({
        baseURL: baseUrl,
        viewport: { width: 1280, height: 720 },
      });
      const page = await context.newPage();
      try {
        const measurement = await measureFirstViewBytes(
          page,
          joinUrl(baseUrl, route),
        );
        rows.push({ route, measurement });
        if (!measurement.verdict.pass) failed = true;
        if (!asJson) {
          process.stdout.write(
            `${printMeasurement(route, measurement, limit)}\n\n`,
          );
        }
      } catch (error) {
        failed = true;
        const message = error instanceof Error ? error.message : String(error);
        process.stderr.write(`${route}: ${message}\n`);
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
  if (asJson) {
    process.stdout.write(
      `${JSON.stringify(
        {
          ceilings: P4_CEILINGS,
          settleMs: FIRST_VIEW_SETTLE_MS,
          kbConvention: '1024-byte kibibytes (same as p-first-view.spec.ts)',
          routes: rows.map((row) => ({
            route: row.route,
            httpStatus: row.measurement.httpStatus,
            pageUrl: displayUrl(row.measurement.pageUrl),
            buckets: row.measurement.buckets,
            total: row.measurement.total,
            transferred: row.measurement.transferred,
            verdict: row.measurement.verdict,
            loadTypeBytes: bytesByLoadType(row.measurement.resources),
            top: topResources(row.measurement.resources, limit).map((item) => ({
              transferredBytes: item.transferredBytes,
              category: item.category,
              loadType: item.loadType,
              url: displayUrl(item.url),
              initiatorType: item.initiatorType,
              initiatorUrl: displayUrl(item.initiatorUrl),
            })),
            resources: row.measurement.resources.map((item) => ({
              transferredBytes: item.transferredBytes,
              category: item.category,
              loadType: item.loadType,
              url: displayUrl(item.url),
              initiatorType: item.initiatorType,
              initiatorUrl: displayUrl(item.initiatorUrl),
            })),
          })),
        },
        null,
        2,
      )}\n`,
    );
  } else {
    process.stdout.write(
      `ceilings: total ${P4_CEILINGS.total} B, html ${P4_CEILINGS.html} B, css ${P4_CEILINGS.css} B, font ${P4_CEILINGS.font} B (1024-byte KB; JS uncapped)\n`,
    );
  }
  process.exit(failed ? 1 : 0);
};

if (invokedAsCli()) {
  void run();
}
