#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// CI first-view byte checker. Playwright + production next start. ADR-0049.
import { spawn, spawnSync } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

import type {
  FirstViewBuckets,
  FirstViewMeasurement,
} from './first-view-bytes.ts';
import {
  countedTotal,
  emptyBuckets,
  measureFirstViewBytes,
} from './first-view-bytes.ts';
import type { BudgetsFile, RouteEntry } from './budgets.ts';
import {
  JITTER_TOLERANCE_BYTES,
  evaluateRouteBudget,
  lookupRatchet,
  parseBudgetsFile,
  totalCapForRoute,
} from './budgets.ts';
import { checkPrecache } from './precache-budget.ts';

const arg = (flag: string, fallback: string): string => {
  const i = process.argv.indexOf(flag);
  const value = i > 0 ? process.argv[i + 1] : undefined;
  return value !== undefined && !value.startsWith('--') ? value : fallback;
};

const flag = (name: string): boolean => process.argv.includes(name);

const fail = (message: string): never => {
  process.stderr.write(`${message}\n`);
  process.exit(1);
};

const required = <T>(value: T | undefined, message: string): T => {
  if (value === undefined) fail(message);
  return value as T;
};

const joinUrl = (base: string, route: string): string => {
  if (/^https?:\/\//i.test(route)) return route;
  const origin = base.replace(/\/+$/, '');
  if (route === '/') return `${origin}/`;
  return `${origin}${route.startsWith('/') ? route : `/${route}`}`;
};

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

type InjectedRoute = {
  readonly route: string;
  readonly httpStatus: number | undefined;
  readonly buckets: FirstViewBuckets;
  readonly jsBodies: Readonly<Record<string, string>>;
};

const parseInjected = (raw: unknown): readonly InjectedRoute[] => {
  if (!isRecord(raw) || !Array.isArray(raw.routes)) {
    fail('--measurements-json must be { "routes": [ ... ] }');
  }
  const payload = raw as Record<string, unknown>;
  const injectedRoutes = payload.routes as unknown[];
  return injectedRoutes.map((item: unknown, index: number) => {
    if (!isRecord(item) || typeof item.route !== 'string') {
      fail(`--measurements-json routes[${index}] needs a route`);
    }
    const row = item as Record<string, unknown>;
    const buckets = isRecord(row.buckets)
      ? {
          html: Number(row.buckets.html) || 0,
          js: Number(row.buckets.js) || 0,
          css: Number(row.buckets.css) || 0,
          font: Number(row.buckets.font) || 0,
          image: Number(row.buckets.image) || 0,
          other: Number(row.buckets.other) || 0,
        }
      : emptyBuckets();
    const jsBodies: Record<string, string> = {};
    if (isRecord(row.jsBodies)) {
      for (const [key, value] of Object.entries(row.jsBodies)) {
        if (typeof value === 'string') jsBodies[key] = value;
      }
    }
    const httpStatus =
      typeof row.httpStatus === 'number' ? row.httpStatus : undefined;
    return { route: row.route as string, httpStatus, buckets, jsBodies };
  });
};

const startServer = (
  root: string,
  listenPort: string,
): { readonly child: ChildProcess; readonly logs: string[] } => {
  const nextBin = path.join(root, 'node_modules/next/dist/bin/next');
  const logs: string[] = [];
  const child = spawn(
    process.execPath,
    [nextBin, 'start', '-H', '127.0.0.1', '-p', listenPort],
    {
      cwd: root,
      env: {
        ...process.env,
        NODE_ENV: 'production',
        PORT: listenPort,
        NEXT_TELEMETRY_DISABLED: '1',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  const onChunk = (chunk: Buffer | string): void => {
    logs.push(chunk.toString());
  };
  child.stdout?.on('data', onChunk);
  child.stderr?.on('data', onChunk);
  child.on('error', (error) => {
    logs.push(error instanceof Error ? error.message : String(error));
  });
  return { child, logs };
};

const stopServer = (child: ChildProcess | undefined): void => {
  if (!child || child.killed || child.exitCode !== null) return;
  child.kill('SIGTERM');
};

const waitForResponse = async (
  target: string,
  budgetMs: number,
  child: ChildProcess | undefined,
  logs: readonly string[],
): Promise<void> => {
  const deadline = Date.now() + budgetMs;
  let lastError = 'no response';
  while (Date.now() < deadline) {
    if (child && child.exitCode !== null) {
      throw new Error(
        `next start exited ${child.exitCode}: ${logs.join('').trim() || lastError}`,
      );
    }
    try {
      const response = await fetch(target, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(5000),
      });
      await response.arrayBuffer();
      return;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      await sleep(250);
    }
  }
  const dumped = logs.length > 0 ? `\n${logs.join('')}` : '';
  throw new Error(
    `no response from ${target} after ${budgetMs}ms: ${lastError}${dumped}`,
  );
};

const launchBrowser = async (
  root: string,
): Promise<Awaited<ReturnType<typeof chromium.launch>>> => {
  try {
    return await chromium.launch({ args: ['--no-sandbox'] });
  } catch {
    spawnSync('pnpm', ['exec', 'playwright', 'install', 'chromium'], {
      cwd: root,
      stdio: 'inherit',
    });
    return await chromium.launch({ args: ['--no-sandbox'] });
  }
};

const forbiddenHitsIn = (
  body: string,
  modules: readonly string[],
): readonly string[] => modules.filter((name) => body.includes(name));

const scanJsBodies = (
  bodies: Readonly<Record<string, string>>,
  modules: readonly string[],
): readonly string[] => {
  const hits = new Set<string>();
  for (const body of Object.values(bodies)) {
    for (const name of forbiddenHitsIn(body, modules)) hits.add(name);
  }
  return [...hits];
};

const fetchJsBodies = async (
  measurement: FirstViewMeasurement,
): Promise<Readonly<Record<string, string>>> => {
  const bodies: Record<string, string> = {};
  for (const item of measurement.resources) {
    if (item.category !== 'js') continue;
    if (!/^https?:\/\//i.test(item.url)) continue;
    try {
      const response = await fetch(item.url, {
        signal: AbortSignal.timeout(10000),
      });
      bodies[item.url] = await response.text();
    } catch {
      bodies[item.url] = '';
    }
  }
  return bodies;
};

const fmt = (n: number): string => `${(n / 1024).toFixed(1)} KiB`;

const issueText = (issues: readonly string[]): string =>
  issues.length ? issues.join(',') : 'ok';

type Row = {
  readonly route: string;
  readonly path: string;
  readonly total: number;
  readonly buckets: FirstViewBuckets;
  readonly httpStatus: number | undefined;
  readonly issues: readonly string[];
  readonly cap: number;
};

const printReport = (
  budgets: BudgetsFile,
  rows: readonly Row[],
  precacheLines: readonly string[],
  failRun: boolean,
): string => {
  const table = [
    '| Route | Total | Cap | HTML | CSS | Font | JS | Issues |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |',
    ...rows.map(
      (row) =>
        `| ${row.route} | ${fmt(row.total)} | ${fmt(row.cap)} | ${fmt(row.buckets.html)} | ${fmt(row.buckets.css)} | ${fmt(row.buckets.font)} | ${fmt(row.buckets.js)} | ${issueText(row.issues)} |`,
    ),
  ];
  const over = rows.filter((row) =>
    row.issues.some(
      (issue) =>
        issue === 'over-total' ||
        issue === 'over-total-cap' ||
        issue === 'stale-exception',
    ),
  );
  if (over.length > 0) {
    table.push('', 'Routes still over budget:');
    for (const row of over) {
      const ratchet = lookupRatchet(budgets.exceptions, row.route);
      table.push(
        `- ${row.route}: total ${fmt(row.total)} (cap ${fmt(row.cap)}). owner ${ratchet?.owner ?? '—'}; target ${ratchet?.targetBytes ?? budgets.totalBytes}. ${ratchet?.comment ?? ''}`,
      );
    }
  }
  return [
    `mode ${budgets.mode}`,
    `ratchet caps include measured spread; jitter ${JITTER_TOLERANCE_BYTES} B applies only to the global P4 total`,
    `P4 total ${budgets.totalBytes} B (HTML ${budgets.htmlBytes}, CSS ${budgets.cssBytes}, font ${budgets.fontBytes}; no JS cap)`,
    ...table,
    ...precacheLines,
    '---tsv',
    'route\ttotal\tcap\thtml\tcss\tfont\tjs\tissues',
    ...rows.map(
      (row) =>
        `${row.route}\t${row.total}\t${row.cap}\t${row.buckets.html}\t${row.buckets.css}\t${row.buckets.font}\t${row.buckets.js}\t${issueText(row.issues)}`,
    ),
    failRun ? 'FAIL' : 'OK',
  ].join('\n');
};

const verdictFor = (
  budgets: BudgetsFile,
  entry: RouteEntry,
  total: number,
  httpStatus: number | undefined,
  forbidden: readonly string[],
): { readonly issues: readonly string[]; readonly cap: number } => {
  const ratchet = lookupRatchet(budgets.exceptions, entry.route);
  const cap = totalCapForRoute(budgets, entry.route);
  const verdict = evaluateRouteBudget({
    route: entry.route,
    total,
    httpStatus,
    optional: entry.optional,
    cap,
    globalCap: budgets.totalBytes,
    jitter: ratchet === undefined ? JITTER_TOLERANCE_BYTES : 0,
    hasRatchet: ratchet !== undefined,
  });
  const issues = [
    ...verdict.issues,
    ...forbidden.map((name) => `forbidden:${name}`),
  ];
  return { issues, cap };
};

const invokedAsCli = (): boolean => {
  const entry = process.argv[1];
  if (entry === undefined) return false;
  return path.resolve(entry) === fileURLToPath(import.meta.url);
};

const run = async (): Promise<void> => {
  const root = path.resolve(arg('--root', '.'));
  const nextDir = path.resolve(root, arg('--next', '.next'));
  const budgetsPath = path.resolve(root, arg('--budgets', 'budgets.json'));
  const modeOverride = arg('--mode', '');
  const parseOnly = flag('--parse-only');
  const precacheOnly = flag('--precache-only');
  const measurementsPath = arg('--measurements-json', '');
  const baseUrlArg = arg('--base-url', '');
  const port = arg('--port', '3010');
  const waitMs = Number.parseInt(arg('--wait-ms', '60000'), 10);

  if (!fs.existsSync(budgetsPath)) {
    fail(`missing ${path.relative(root, budgetsPath)}`);
  }
  const readJson = (abs: string): unknown => {
    try {
      return JSON.parse(fs.readFileSync(abs, 'utf8'));
    } catch (error) {
      return fail(
        `${path.relative(root, abs)} is not JSON: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  };
  const budgets = parseBudgetsFile(readJson(budgetsPath), modeOverride);

  if (parseOnly) {
    process.stdout.write(`mode ${budgets.mode}\nOK\n`);
    return;
  }

  let failPrecache = false;
  let precacheLines: readonly string[] = [];
  if (budgets.precacheGzipBytes !== undefined) {
    const precache = checkPrecache({
      root,
      nextDir,
      cap: budgets.precacheGzipBytes,
    });
    precacheLines = precache.lines;
    failPrecache = !precache.ok;
  }

  if (precacheOnly) {
    const body = [...precacheLines, failPrecache ? 'FAIL' : 'OK'].join('\n');
    process.stdout.write(`${body}\n`);
    if (failPrecache) process.exit(1);
    return;
  }

  const rows: Row[] = [];
  let injected: readonly InjectedRoute[] | undefined;
  if (measurementsPath !== '') {
    injected = parseInjected(
      JSON.parse(fs.readFileSync(path.resolve(root, measurementsPath), 'utf8')),
    );
  }

  if (injected !== undefined) {
    const byRoute = new Map(injected.map((item) => [item.route, item]));
    for (const entry of budgets.routes) {
      const measured = required(
        byRoute.get(entry.route),
        `missing measurement for ${entry.route}`,
      );
      const total = countedTotal(measured.buckets);
      const forbidden = scanJsBodies(
        measured.jsBodies,
        budgets.forbiddenModules,
      );
      const { issues, cap } = verdictFor(
        budgets,
        entry,
        total,
        measured.httpStatus,
        forbidden,
      );
      rows.push({
        route: entry.route,
        path: entry.path,
        total,
        buckets: measured.buckets,
        httpStatus: measured.httpStatus,
        issues,
        cap,
      });
    }
  } else {
    const manifestPath = path.join(nextDir, 'build-manifest.json');
    if (!fs.existsSync(manifestPath)) {
      fail('missing .next/build-manifest.json; run next build first');
    }
    const start = baseUrlArg === '';
    const baseUrl = start ? `http://127.0.0.1:${port}` : baseUrlArg;
    let child: ChildProcess | undefined;
    let logs: string[] = [];
    try {
      if (start) {
        const started = startServer(root, port);
        child = started.child;
        logs = started.logs;
      }
      await waitForResponse(
        joinUrl(baseUrl, '/healthz'),
        Number.isFinite(waitMs) ? waitMs : 60000,
        child,
        logs,
      );
      const browser = await launchBrowser(root);
      try {
        for (const entry of budgets.routes) {
          const context = await browser.newContext({
            baseURL: baseUrl,
            viewport: { width: 1280, height: 720 },
          });
          const page = await context.newPage();
          try {
            const measurement = await measureFirstViewBytes(
              page,
              joinUrl(baseUrl, entry.path),
            );
            const jsBodies = await fetchJsBodies(measurement);
            const forbidden = scanJsBodies(jsBodies, budgets.forbiddenModules);
            const { issues, cap } = verdictFor(
              budgets,
              entry,
              measurement.total,
              measurement.httpStatus,
              forbidden,
            );
            rows.push({
              route: entry.route,
              path: entry.path,
              total: measurement.total,
              buckets: measurement.buckets,
              httpStatus: measurement.httpStatus,
              issues,
              cap,
            });
          } finally {
            await context.close();
          }
        }
      } finally {
        await browser.close();
      }
    } finally {
      stopServer(child);
    }
  }

  const failSize = (issue: string): boolean =>
    issue === 'over-total' ||
    issue === 'over-total-cap' ||
    issue === 'stale-exception';
  const failForbidden = rows.some((row) =>
    row.issues.some((issue) => issue.startsWith('forbidden:')),
  );
  const failRun =
    failPrecache ||
    failForbidden ||
    (budgets.mode === 'enforce' &&
      rows.some((row) => row.issues.some(failSize)));

  const body = printReport(budgets, rows, precacheLines, failRun);
  process.stdout.write(`${body}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    const extra = precacheLines.length ? `\n${precacheLines.join('\n')}\n` : '';
    const table = body
      .split('\n')
      .filter((line) => line.startsWith('|') || line.startsWith('Routes '));
    fs.appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `## First-view budget (${budgets.mode}; ratchet spread in cap; jitter ${JITTER_TOLERANCE_BYTES} B on global total only)\n\n${table.join('\n')}${extra}\n`,
    );
  }
  if (failRun) process.exit(1);
};

if (invokedAsCli()) {
  void run().catch((error) => {
    fail(error instanceof Error ? error.message : String(error));
  });
}
