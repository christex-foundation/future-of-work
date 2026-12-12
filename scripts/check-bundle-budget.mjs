#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Per-route gzip JS budget from Next build output. ADR-0038.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const SKIP = new Set(['/_app', '/_document']);
const JS_REF =
  /(?:^|[^A-Za-z0-9_])(?:\/_next\/)?(static\/[A-Za-z0-9._/-]+\.js)/g;
/** Gzip of the same graph jitters a few bytes across CI packs. Caps stay exact. */
const JITTER_TOLERANCE_BYTES = 1024;

const exceedsCap = (bytes, cap) => bytes > cap + JITTER_TOLERANCE_BYTES;

const arg = (flag, fallback) => {
  const i = process.argv.indexOf(flag);
  const value = i > 0 ? process.argv[i + 1] : undefined;
  return value && !value.startsWith('--') ? value : fallback;
};

const fail = (message) => {
  process.stderr.write(`${message}\n`);
  process.exit(1);
};

const isJs = (file) => typeof file === 'string' && file.endsWith('.js');

const isNomodulePolyfill = (file) => isJs(file) && !file.endsWith('.module.js');

export const extractJs = (text) =>
  new Set([...text.matchAll(JS_REF)].map((match) => match[1]));

export const normRoute = (route) => {
  if (typeof route !== 'string' || route === '') return '';
  if (route === '/') return '/';
  let value = route.replace(/\/+$/, '');
  if (value.endsWith('/page')) value = value.slice(0, -5) || value;
  return value.startsWith('/') ? value : `/${value}`;
};

const filesOf = (map, route) => {
  if (!map || typeof map !== 'object' || Array.isArray(map)) return [];
  if (map[route]) return map[route];
  const raw = Object.keys(map).find((key) => normRoute(key) === route);
  return raw ? map[raw] : [];
};

const addFiles = (into, list, skipLow) => {
  if (!Array.isArray(list)) return;
  for (const file of list) {
    if (!isJs(file)) continue;
    const rel = file.replace(/^\/_next\//, '');
    if (!skipLow.has(rel)) into.add(rel);
  }
};

const isAppRouterRoute = (appPages, route) => {
  const list = filesOf(appPages, route);
  return Array.isArray(list) && list.some(isJs);
};

/**
 * Eager JS files for one route. Pages Router matches that route's HTML
 * script tags: `pages[route]`, `pages["/_app"]`, and polyfill/framework
 * files Next emits as module script tags. `rootMainFiles` count only for
 * App Router routes. `lowPriorityFiles` and nomodule `polyfillFiles` are
 * out.
 */
export const eagerFilesFor = (buildManifest, appPages, route) => {
  const pages =
    buildManifest?.pages &&
    typeof buildManifest.pages === 'object' &&
    !Array.isArray(buildManifest.pages)
      ? buildManifest.pages
      : {};
  const skipLow = new Set((buildManifest?.lowPriorityFiles ?? []).filter(isJs));
  const files = new Set();
  if (isAppRouterRoute(appPages, route)) {
    addFiles(files, buildManifest?.rootMainFiles, skipLow);
    addFiles(files, filesOf(appPages, route), skipLow);
    return files;
  }
  addFiles(files, pages['/_app'], skipLow);
  addFiles(files, filesOf(pages, route), skipLow);
  addFiles(
    files,
    (buildManifest?.polyfillFiles ?? []).filter(
      (file) => isJs(file) && !isNomodulePolyfill(file),
    ),
    skipLow,
  );
  const runtime = buildManifest?.externalBrowserRuntimeFile;
  if (typeof runtime === 'string') addFiles(files, [runtime], skipLow);
  return files;
};

const invokedAsCli = () => {
  const entry = process.argv[1];
  if (entry === undefined) return false;
  return path.resolve(entry) === fileURLToPath(import.meta.url);
};

const run = () => {
  const root = path.resolve(arg('--root', '.'));
  const nextDir = path.resolve(root, arg('--next', '.next'));
  const budgetsPath = path.resolve(root, arg('--budgets', 'budgets.json'));
  const inventoryPath = path.resolve(
    root,
    arg('--inventory', 'docs/architecture/route-inventory.json'),
  );
  const modeOverride = arg('--mode', '');

  const exists = (abs) => fs.existsSync(abs) && fs.statSync(abs).isFile();

  const readJson = (abs) => {
    try {
      return JSON.parse(fs.readFileSync(abs, 'utf8'));
    } catch (error) {
      fail(`${path.relative(root, abs)} is not JSON: ${error.message}`);
    }
  };

  const parseBudgets = (raw) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      fail('budgets.json is not an object');
    }
    const mode = modeOverride || raw.mode;
    if (mode !== 'report' && mode !== 'enforce') {
      fail('budgets.json mode must be report or enforce');
    }
    for (const key of ['eagerBytes', 'eagerWarnBytes', 'totalBytes']) {
      if (!Number.isInteger(raw[key]) || raw[key] <= 0) {
        fail(`budgets.json ${key} must be a positive integer`);
      }
    }
    if (
      !Array.isArray(raw.forbiddenModules) ||
      raw.forbiddenModules.some((item) => typeof item !== 'string' || !item)
    ) {
      fail('budgets.json forbiddenModules must be a string array');
    }
    if (
      !raw.routes ||
      typeof raw.routes !== 'object' ||
      Array.isArray(raw.routes)
    ) {
      fail('budgets.json routes must be an object');
    }
    const routes = {};
    for (const [key, value] of Object.entries(raw.routes)) {
      const route = normRoute(key);
      if (!route) fail('budgets.json routes has an empty key');
      routes[route] = value && typeof value === 'object' ? value : {};
    }
    const exceptions = [];
    const exceptionSeen = new Set();
    if (raw.exceptions !== undefined && !Array.isArray(raw.exceptions)) {
      fail('budgets.json exceptions must be an array');
    }
    for (const item of raw.exceptions ?? []) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        fail('budgets.json exceptions entries must be objects');
      }
      const route = normRoute(item.route);
      if (!route) fail('budgets.json exceptions entry needs a route');
      if (exceptionSeen.has(route)) {
        fail(`budgets.json exceptions duplicate route ${route}`);
      }
      exceptionSeen.add(route);
      if (!routes[route]) {
        fail(`budgets.json exceptions ${route} is not in routes`);
      }
      if (!Number.isInteger(item.eagerBytes) || item.eagerBytes <= 0) {
        fail(
          `budgets.json exceptions ${route} eagerBytes must be a positive integer`,
        );
      }
      if (!Number.isInteger(item.totalBytes) || item.totalBytes <= 0) {
        fail(
          `budgets.json exceptions ${route} totalBytes must be a positive integer`,
        );
      }
      if (typeof item.reason !== 'string' || !item.reason.trim()) {
        fail(
          `budgets.json exceptions ${route} reason must be a non-empty string`,
        );
      }
      if (
        item.eagerBytes <= raw.eagerBytes &&
        item.totalBytes <= raw.totalBytes
      ) {
        fail(
          `budgets.json exceptions ${route} meets the global budget; remove it`,
        );
      }
      exceptions.push({
        route,
        eagerBytes: item.eagerBytes,
        totalBytes: item.totalBytes,
        reason: item.reason.trim(),
      });
    }
    let precacheGzipBytes;
    if (raw.precacheGzipBytes !== undefined) {
      if (
        !Number.isInteger(raw.precacheGzipBytes) ||
        raw.precacheGzipBytes <= 0
      ) {
        fail('budgets.json precacheGzipBytes must be a positive integer');
      }
      precacheGzipBytes = raw.precacheGzipBytes;
    }
    return { ...raw, mode, routes, exceptions, precacheGzipBytes };
  };

  if (!exists(budgetsPath)) fail(`missing ${path.relative(root, budgetsPath)}`);
  const manifestPath = path.join(nextDir, 'build-manifest.json');
  if (!exists(manifestPath))
    fail('missing .next/build-manifest.json; run next build first');

  const budgets = parseBudgets(readJson(budgetsPath));
  const buildManifest = readJson(manifestPath);
  const appPages = exists(path.join(nextDir, 'app-build-manifest.json'))
    ? (readJson(path.join(nextDir, 'app-build-manifest.json')).pages ?? {})
    : {};
  const pages =
    buildManifest.pages && typeof buildManifest.pages === 'object'
      ? buildManifest.pages
      : fail('build-manifest.json pages missing');
  const skipLow = new Set((buildManifest.lowPriorityFiles ?? []).filter(isJs));
  const gzipCache = new Map();

  const gzipFile = (rel) => {
    if (gzipCache.has(rel)) return gzipCache.get(rel);
    const abs = path.join(nextDir, rel);
    if (!exists(abs)) fail(`missing chunk ${rel}`);
    const size = zlib.gzipSync(fs.readFileSync(abs)).length;
    gzipCache.set(rel, size);
    return size;
  };

  const sumGzip = (files) =>
    [...files].reduce((n, file) => n + gzipFile(file), 0);

  const inventoryPublic = new Set();
  if (exists(inventoryPath)) {
    const list = readJson(inventoryPath).routes;
    if (Array.isArray(list)) {
      for (const item of list) {
        if (item?.kind === 'page' && item?.auth === 'public') {
          const route = normRoute(item.path);
          if (route) inventoryPublic.add(route);
        }
      }
    }
  }

  const routeSet = new Set();
  for (const map of [pages, appPages]) {
    for (const key of Object.keys(map)) {
      const route = normRoute(key);
      if (route && !SKIP.has(route)) routeSet.add(route);
    }
  }

  const deferredFor = (eager) => {
    const extra = new Set();
    for (const rel of eager) {
      const abs = path.join(nextDir, rel);
      if (!exists(abs)) continue;
      for (const ref of extractJs(fs.readFileSync(abs, 'utf8'))) {
        if (
          !eager.has(ref) &&
          !skipLow.has(ref) &&
          exists(path.join(nextDir, ref))
        ) {
          extra.add(ref);
        }
      }
    }
    return extra;
  };

  const isPublic = (route, rule) => {
    if (rule && Object.hasOwn(rule, 'public')) return rule.public === true;
    if (inventoryPublic.size > 0) return inventoryPublic.has(route);
    return true;
  };

  const hitsIn = (files, needles) => {
    const text = [...files]
      .map((rel) => {
        const abs = path.join(nextDir, rel);
        return exists(abs) ? fs.readFileSync(abs, 'utf8') : '';
      })
      .join('\n');
    return needles.filter((needle) => text.includes(needle));
  };

  const exceptionByRoute = new Map(
    budgets.exceptions.map((item) => [item.route, item]),
  );
  const unusedExceptions = budgets.exceptions
    .map((item) => item.route)
    .filter((route) => !routeSet.has(route));

  const rows = [];
  const missing = [];
  for (const route of [...routeSet].sort()) {
    const rule = budgets.routes[route];
    if (!rule) {
      missing.push(route);
      continue;
    }
    const eagerFiles = eagerFilesFor(buildManifest, appPages, route);
    const eagerBytes = sumGzip(eagerFiles);
    const totalBytes = eagerBytes + sumGzip(deferredFor(eagerFiles));
    const eagerLimit = Number.isInteger(rule.eagerBytes)
      ? rule.eagerBytes
      : budgets.eagerBytes;
    const eagerWarn = Number.isInteger(rule.eagerWarnBytes)
      ? rule.eagerWarnBytes
      : budgets.eagerWarnBytes;
    const totalLimit = Number.isInteger(rule.totalBytes)
      ? rule.totalBytes
      : budgets.totalBytes;
    const exception = exceptionByRoute.get(route);
    const issues = [];
    if (exception) {
      if (eagerBytes <= eagerLimit && totalBytes <= totalLimit) {
        issues.push('stale-exception');
      } else {
        if (exceedsCap(eagerBytes, exception.eagerBytes))
          issues.push('over-eager-cap');
        else if (eagerBytes > eagerLimit) issues.push('excepted-eager');
        else if (eagerBytes > eagerWarn) issues.push('warn-eager');
        if (exceedsCap(totalBytes, exception.totalBytes))
          issues.push('over-total-cap');
        else if (totalBytes > totalLimit) issues.push('excepted-total');
      }
    } else {
      if (exceedsCap(eagerBytes, eagerLimit)) issues.push('over-eager');
      else if (eagerBytes > eagerWarn) issues.push('warn-eager');
      if (exceedsCap(totalBytes, totalLimit)) issues.push('over-total');
    }
    if (isPublic(route, rule)) {
      for (const hit of hitsIn(eagerFiles, budgets.forbiddenModules)) {
        issues.push(`forbidden:${hit}`);
      }
    }
    rows.push({ route, eagerBytes, totalBytes, issues });
  }

  const failSize = (issue) =>
    issue === 'over-eager' ||
    issue === 'over-total' ||
    issue === 'over-eager-cap' ||
    issue === 'over-total-cap' ||
    issue === 'stale-exception';

  const failForbidden = rows.some((row) =>
    row.issues.some((issue) => issue.startsWith('forbidden:')),
  );

  const extractPrecacheEntries = (source) => {
    const urls = [];
    const seen = new Set();
    for (const match of source.matchAll(/\burl"?\s*:\s*"(\/[^"]+)"/g)) {
      const url = match[1];
      if (!url || seen.has(url)) continue;
      seen.add(url);
      urls.push(url);
    }
    return urls;
  };

  const fileForPrecacheUrl = (url) => {
    let pathname = url;
    try {
      pathname = new URL(url, 'http://local.invalid').pathname;
    } catch {
      pathname = url;
    }
    if (pathname.startsWith('/_next/')) {
      return path.join(nextDir, pathname.slice('/_next/'.length));
    }
    return path.join(root, 'public', pathname.replace(/^\//, ''));
  };

  const gzipAbs = (abs) => zlib.gzipSync(fs.readFileSync(abs)).length;

  const precacheLines = [];
  let failPrecache = false;
  if (budgets.precacheGzipBytes !== undefined) {
    const swAbs = path.join(root, 'public/sw.js');
    if (!exists(swAbs)) {
      failPrecache = true;
      precacheLines.push(
        'missing public/sw.js; run serwist build after next build',
      );
    } else {
      const urls = extractPrecacheEntries(fs.readFileSync(swAbs, 'utf8'));
      if (!urls.includes('/offline.html')) {
        failPrecache = true;
        precacheLines.push('public/sw.js precache is missing /offline.html');
      }
      const files = [swAbs];
      for (const url of urls) {
        const abs = fileForPrecacheUrl(url);
        if (!exists(abs)) {
          failPrecache = true;
          precacheLines.push(`missing precache file ${url}`);
          continue;
        }
        files.push(abs);
      }
      let precacheBytes = 0;
      const seen = new Set();
      for (const abs of files) {
        if (seen.has(abs)) continue;
        seen.add(abs);
        precacheBytes += gzipAbs(abs);
      }
      precacheLines.push(
        `precache gzip ${precacheBytes} / ${budgets.precacheGzipBytes} (${urls.length} urls)`,
      );
      if (exceedsCap(precacheBytes, budgets.precacheGzipBytes)) {
        failPrecache = true;
        precacheLines.push('precache over 300 KiB gzip');
      }
    }
  }

  const failRun =
    missing.length > 0 ||
    unusedExceptions.length > 0 ||
    failForbidden ||
    failPrecache ||
    (budgets.mode === 'enforce' &&
      rows.some((row) => row.issues.some(failSize)));

  const fmt = (n) => `${(n / 1024).toFixed(1)} KiB`;
  const issueText = (issues) => (issues.length ? issues.join(',') : 'ok');
  const table = [
    '| Route | Eager gzip | Total gzip | Issues |',
    '| --- | ---: | ---: | --- |',
    ...rows
      .slice()
      .sort((a, b) => b.eagerBytes - a.eagerBytes)
      .map(
        (row) =>
          `| ${row.route} | ${fmt(row.eagerBytes)} | ${fmt(row.totalBytes)} | ${issueText(row.issues)} |`,
      ),
  ];
  if (missing.length) {
    table.push('', 'Missing budget entries:');
    for (const route of missing) table.push(`- ${route}`);
  }
  if (unusedExceptions.length) {
    table.push('', 'Unused exceptions:');
    for (const route of unusedExceptions) table.push(`- ${route}`);
  }
  const exceptedRows = rows.filter((row) =>
    row.issues.some(
      (issue) =>
        issue === 'excepted-eager' ||
        issue === 'excepted-total' ||
        issue === 'over-eager-cap' ||
        issue === 'over-total-cap' ||
        issue === 'stale-exception',
    ),
  );
  if (exceptedRows.length) {
    table.push('', 'Routes still over budget:');
    for (const row of exceptedRows) {
      const exception = exceptionByRoute.get(row.route);
      const reason = exception?.reason ?? '';
      table.push(
        `- ${row.route}: eager ${fmt(row.eagerBytes)} (cap ${fmt(exception?.eagerBytes ?? 0)}), total ${fmt(row.totalBytes)} (cap ${fmt(exception?.totalBytes ?? 0)}). ${reason}`,
      );
    }
  }

  const body = [
    `mode ${budgets.mode}`,
    `jitter tolerance ${JITTER_TOLERANCE_BYTES} B`,
    ...table,
    ...precacheLines,
    '---tsv',
    'route\teager\ttotal\tissues',
    ...rows.map(
      (row) =>
        `${row.route}\t${row.eagerBytes}\t${row.totalBytes}\t${issueText(row.issues)}`,
    ),
    ...missing.map((route) => `${route}\t\t\tmissing`),
    failRun ? 'FAIL' : 'OK',
  ].join('\n');

  process.stdout.write(`${body}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    const extra = precacheLines.length ? `\n${precacheLines.join('\n')}\n` : '';
    fs.appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `## Bundle budget (${budgets.mode}, jitter ${JITTER_TOLERANCE_BYTES} B)\n\n${table.join('\n')}${extra}\n`,
    );
  }
  if (failRun) process.exit(1);
};

if (invokedAsCli()) run();
