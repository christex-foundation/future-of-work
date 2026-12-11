#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

import { joinOriginPath, parseNamedOrigin } from '../staging-checks.mjs';
import {
  TABLE,
  assertFirstView,
  assertNav,
  assertOrigins,
  assertApiP95,
  assertTtfb,
  displayOrigins,
  isApiUrl,
  limits as budgetLimits,
  originHosts,
  resolvePath,
} from './budget.mjs';
import {
  gateAndDiscover,
  headersFor,
  redactOutput,
} from './write-lhci-config.mjs';

const arg = (flag) => {
  const index = process.argv.indexOf(flag);
  const value = index > 0 ? process.argv[index + 1] : undefined;
  return value !== undefined && !value.startsWith('--') ? value : undefined;
};

const fail = (message, origin) => {
  process.stderr.write(`${redactOutput(message, origin)}\n`);
  process.exit(1);
};

const attachNetwork = async (page, cacheDisabled) => {
  const client = await page.context().newCDPSession(page);
  await client.send('Network.enable');
  await client.send('Network.setCacheDisabled', { cacheDisabled });
  const throttle = TABLE.throttle.playwright;
  await client.send('Network.emulateNetworkConditions', {
    offline: false,
    downloadThroughput: throttle.downloadBps,
    uploadThroughput: throttle.uploadBps,
    latency: throttle.latencyMs,
  });
  await client.send('Emulation.setCPUThrottlingRate', { rate: throttle.cpu });
  const byId = new Map();
  let loaded = false;
  let markAfter = false;
  client.on('Network.requestWillBeSent', (event) => {
    byId.set(event.requestId, {
      url: event.request.url,
      type: event.type || '',
      mime: '',
      transferSize: 0,
      startedBeforeLoad: !loaded,
      responseBeforeLoad: false,
      afterMark: markAfter,
      modulepreload: event.initiator?.type === 'preload',
      start: event.timestamp,
      durationMs: 0,
    });
  });
  client.on('Network.responseReceived', (event) => {
    const row = byId.get(event.requestId);
    if (!row) return;
    row.mime = event.response.mimeType || '';
    row.type = event.type || row.type;
    row.responseBeforeLoad = !loaded;
    row.status = event.response.status;
  });
  client.on('Network.loadingFinished', (event) => {
    const row = byId.get(event.requestId);
    if (!row) return;
    row.transferSize = event.encodedDataLength;
    row.durationMs = (event.timestamp - row.start) * 1000;
  });
  return {
    client,
    rows: () => [...byId.values()],
    markLoad: () => {
      loaded = true;
    },
    armMark: () => {
      markAfter = true;
    },
  };
};

const ttfbOf = async (page) =>
  page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0];
    return nav ? nav.responseStart : 0;
  });

const run = async () => {
  const parsed = parseNamedOrigin(process.env.STAGING_URL, 'STAGING_URL');
  if (!parsed.ok) fail(parsed.reason, '');
  const origin = parsed.origin;
  const stagingHost = new URL(origin).hostname;
  const extraHeaders = headersFor(stagingHost);
  const impossible =
    process.argv.includes('--impossible') ||
    process.env.IMPOSSIBLE_BUDGET === 'true';
  const cap = budgetLimits(impossible);
  const outDir = arg('--out');
  let discovered;
  try {
    discovered = await gateAndDiscover(origin);
  } catch {
    fail('fetch-failed', origin);
  }
  if (!discovered.ok) fail(discovered.reason, origin);

  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const misses = [];
  const routes = [];
  const apiDurations = [];

  const loadPath = async (requestPath, cacheDisabled) => {
    const context = await browser.newContext({
      extraHTTPHeaders: extraHeaders,
    });
    const page = await context.newPage();
    const net = await attachNetwork(page, cacheDisabled);
    await page.goto(joinOriginPath(origin, requestPath), {
      waitUntil: 'load',
      timeout: 60_000,
    });
    net.markLoad();
    await page
      .waitForLoadState('networkidle', { timeout: 15_000 })
      .catch(() => {});
    const ttfbMs = await ttfbOf(page);
    const resources = net.rows();
    for (const row of resources) {
      if (isApiUrl(row.url) && row.durationMs > 0)
        apiDurations.push(row.durationMs);
    }
    await context.close();
    return { resources, ttfbMs };
  };

  try {
    for (const token of TABLE.routes.firstView) {
      const requestPath = resolvePath(token, discovered.path);
      const { resources, ttfbMs } = await loadPath(requestPath, true);
      const first = assertFirstView(resources, cap.bytes);
      const hosts = originHosts(resources.map((row) => row.url));
      const originMisses = assertOrigins(hosts, stagingHost);
      misses.push(
        ...first.misses,
        ...originMisses,
        ...assertTtfb(ttfbMs, cap.times.ttfbMs),
      );
      routes.push({
        path: requestPath,
        bytes: {
          critical: first.buckets.critical,
          html: first.buckets.html,
          css: first.buckets.css,
          fonts: first.buckets.fonts,
        },
        origins: displayOrigins(hosts, stagingHost),
        ttfbMs,
      });
    }

    const earnPath = '/earn';
    if (!TABLE.routes.firstView.includes(earnPath)) {
      const extra = await loadPath(earnPath, true);
      misses.push(...assertTtfb(extra.ttfbMs, cap.times.ttfbMs));
      routes.push({ path: earnPath, ttfbMs: extra.ttfbMs });
    }

    const context = await browser.newContext({
      extraHTTPHeaders: extraHeaders,
    });
    const page = await context.newPage();
    const net = await attachNetwork(page, false);
    await page.goto(joinOriginPath(origin, TABLE.routes.p8From), {
      waitUntil: 'load',
      timeout: 60_000,
    });
    net.markLoad();
    const listing = page.locator('a[href^="/earn/listing/"]');
    if ((await listing.count()) === 0) {
      misses.push('no listing href on /earn/jobs');
    } else {
      net.armMark();
      await Promise.all([
        page.waitForURL('**/earn/listing/**', { timeout: 30_000 }),
        listing.first().click(),
      ]);
      await page
        .waitForLoadState('networkidle', { timeout: 15_000 })
        .catch(() => {});
      const nav = assertNav(
        net.rows().filter((row) => row.afterMark),
        cap.bytes.nav,
      );
      misses.push(...nav.misses);
      routes.push({ path: 'nav', bytes: { nav: nav.bytes } });
    }
    await context.close();
  } finally {
    await browser.close();
  }

  const api = assertApiP95(apiDurations, cap.times.apiP95Ms);
  misses.push(...api.misses);
  const apiP95Ms = api.apiP95Ms;

  const summary = {
    ok: misses.length === 0,
    jobDetailPath: discovered.path,
    routes,
    apiP95Ms,
    apiSamples: apiDurations.length,
    misses,
  };
  const text = redactOutput(`${JSON.stringify(summary)}\n`, origin);
  process.stdout.write(text);
  if (outDir) {
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, 'summary.json'), text);
  }
  return summary.ok ? 0 : 1;
};

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  run()
    .then((code) => process.exit(code))
    .catch((error) => {
      const message = error instanceof Error ? error.message : 'error';
      process.stderr.write(
        `${redactOutput(message, process.env.STAGING_URL ?? '')}\n`,
      );
      process.exit(1);
    });
}
