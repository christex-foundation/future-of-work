#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KIB = 1024;
export const JOB_DETAIL = 'job-detail';

export const TABLE = {
  routes: {
    firstView: ['/', '/earn/jobs', JOB_DETAIL, '/earn/signin'],
    p15: ['/', '/earn/jobs', JOB_DETAIL, '/earn/signin', '/earn'],
    slow4g: ['/', '/earn/jobs', '/earn/signin', JOB_DETAIL],
    j26: ['/', '/earn/jobs', JOB_DETAIL],
    p8From: '/earn/jobs',
  },
  bytes: {
    critical: 220 * KIB,
    html: 40 * KIB,
    css: 30 * KIB,
    fonts: 90 * KIB,
    nav: 20 * KIB,
  },
  times: { ttfbMs: 800, apiP95Ms: 500 },
  throttle: {
    latencyFactor: 3.75,
    slow4g: {
      rttMs: 150,
      throughputKbps: 1638.4,
      uploadThroughputKbps: 750,
      cpu: 4,
    },
    j26: {
      rttMs: 300,
      throughputKbps: 400,
      uploadThroughputKbps: 400,
      cpu: 4,
    },
    playwright: {
      downloadBps: 400000 / 8,
      uploadBps: 400000 / 8,
      latencyMs: 300,
      cpu: 4,
    },
  },
  scores: {
    slow4g: { lcp: 2500, cls: 0.1, tbt: 300, serverResponse: 800 },
    j26: { lcp: 5000, interactive: 8000 },
  },
  origins: { max: 2 },
  listingHrefRe: /href=["'](\/earn\/listing\/[A-Za-z0-9._~-]+\/?)["']/i,
};

export function limits(impossible) {
  if (!impossible) {
    return {
      bytes: TABLE.bytes,
      times: TABLE.times,
      slow4g: TABLE.scores.slow4g,
      j26: TABLE.scores.j26,
    };
  }
  return {
    bytes: { critical: 1, html: 1, css: 1, fonts: 1, nav: 1 },
    times: { ttfbMs: 1, apiP95Ms: 1 },
    slow4g: { lcp: 1, cls: 1, tbt: 1, serverResponse: 1 },
    j26: { lcp: 1, interactive: 1 },
  };
}

export function resolvePath(token, jobDetailPath) {
  return token === JOB_DETAIL ? jobDetailPath : token;
}

export function findJobDetailPath(html) {
  const match = TABLE.listingHrefRe.exec(html);
  if (!match) return { ok: false, reason: 'no listing href on /earn/jobs' };
  return { ok: true, path: match[1] };
}

const parsedUrl = (url) => {
  try {
    return new URL(url);
  } catch (error) {
    if (error instanceof TypeError) return undefined;
    throw error;
  }
};

const urlPath = (url) => parsedUrl(url)?.pathname ?? '';

export function isWoff2Font(resource) {
  const mime = String(resource.mime || '').toLowerCase();
  return mime.includes('woff2') || /\.woff2$/i.test(urlPath(resource.url));
}

export function isApiUrl(url) {
  return urlPath(url).startsWith('/api/');
}

export function resourceKind(resource) {
  const type = String(resource.type || '').toLowerCase();
  const mime = String(resource.mime || '').toLowerCase();
  const pathname = urlPath(resource.url);
  if (type === 'document' || mime.includes('text/html')) return 'html';
  if (
    type === 'stylesheet' ||
    mime.includes('text/css') ||
    pathname.endsWith('.css')
  ) {
    return 'css';
  }
  if (
    type === 'font' ||
    mime.includes('font') ||
    /\.(woff2|woff|ttf|otf|eot)$/i.test(pathname)
  ) {
    return 'font';
  }
  if (
    type === 'script' ||
    mime.includes('javascript') ||
    resource.modulepreload
  ) {
    return 'js';
  }
  if (type === 'image' || mime.startsWith('image/')) return 'image';
  if (
    type === 'media' ||
    type === 'video' ||
    type === 'audio' ||
    mime.startsWith('audio/') ||
    mime.startsWith('video/')
  ) {
    return 'media';
  }
  return 'other';
}

export function isCritical(resource) {
  const kind = resourceKind(resource);
  if (kind === 'html' || kind === 'css' || kind === 'font') return true;
  if (kind === 'js' && resource.startedBeforeLoad) return true;
  if (kind === 'image' && resource.responseBeforeLoad) return true;
  return false;
}

export function sumByKind(resources) {
  const buckets = {
    html: 0,
    css: 0,
    fonts: 0,
    js: 0,
    image: 0,
    media: 0,
    other: 0,
    critical: 0,
  };
  let fontFails = 0;
  for (const resource of resources) {
    const kind = resourceKind(resource);
    const size = resource.transferSize || 0;
    if (kind === 'html') buckets.html += size;
    else if (kind === 'css') buckets.css += size;
    else if (kind === 'font') {
      buckets.fonts += size;
      if (!isWoff2Font(resource)) fontFails += 1;
    } else if (kind === 'js') buckets.js += size;
    else if (kind === 'image') buckets.image += size;
    else if (kind === 'media') buckets.media += size;
    else buckets.other += size;
    if (isCritical(resource)) buckets.critical += size;
  }
  return { buckets, fontFails };
}

export function assertFirstView(resources, byteLimits) {
  const { buckets, fontFails } = sumByKind(resources);
  const misses = [];
  if (buckets.critical > byteLimits.critical) {
    misses.push(`critical ${buckets.critical} > ${byteLimits.critical}`);
  }
  if (buckets.html > byteLimits.html) {
    misses.push(`html ${buckets.html} > ${byteLimits.html}`);
  }
  if (buckets.css > byteLimits.css) {
    misses.push(`css ${buckets.css} > ${byteLimits.css}`);
  }
  if (buckets.fonts > byteLimits.fonts) {
    misses.push(`fonts ${buckets.fonts} > ${byteLimits.fonts}`);
  }
  if (fontFails) misses.push('font not woff2');
  return { buckets, misses };
}

export function assertNav(resources, limit) {
  let bytes = 0;
  for (const resource of resources) {
    const kind = resourceKind(resource);
    if (kind === 'image' || kind === 'media') continue;
    bytes += resource.transferSize || 0;
  }
  const misses = bytes > limit ? [`nav ${bytes} > ${limit}`] : [];
  return { bytes, misses };
}

export function percentile(values, p) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, index)];
}

export function assertTtfb(ttfbMs, limit) {
  return ttfbMs > limit ? [`ttfb ${ttfbMs} > ${limit}`] : [];
}

export function assertApiP95(durations, limit) {
  if (durations.length === 0) {
    return { apiP95Ms: 0, misses: ['api-p95 no samples'] };
  }
  const apiP95Ms = percentile(durations, 95);
  const misses = apiP95Ms > limit ? [`api-p95 ${apiP95Ms} > ${limit}`] : [];
  return { apiP95Ms, misses };
}

export function isCloudinaryHost(host) {
  return host === 'res.cloudinary.com' || host.endsWith('.cloudinary.com');
}

export function isAllowedAssetHost(host, stagingHost) {
  return host === stagingHost || isCloudinaryHost(host);
}

const SKIP_PROTOCOLS = new Set([
  'chrome-extension:',
  'data:',
  'blob:',
  'about:',
]);

export function originHosts(urls) {
  const hosts = [];
  for (const url of urls) {
    const parsed = parsedUrl(url);
    if (!parsed || SKIP_PROTOCOLS.has(parsed.protocol)) continue;
    const host = parsed.hostname;
    if (host && !hosts.includes(host)) hosts.push(host);
  }
  return hosts;
}

export function displayOrigins(hosts, stagingHost) {
  return hosts.map((host) => (host === stagingHost ? '[staging]' : host));
}

export function assertOrigins(hosts, stagingHost, max = TABLE.origins.max) {
  const misses = [];
  if (hosts.length > max) misses.push(`origins ${hosts.length} > ${max}`);
  for (const host of hosts) {
    if (!isAllowedAssetHost(host, stagingHost))
      misses.push('origin not allowed');
  }
  return misses;
}

export function redactOrigin(text, origin) {
  let out = String(text);
  const parsed = parsedUrl(origin);
  if (!parsed) return out;
  for (const token of [origin, parsed.origin, parsed.host, parsed.hostname]) {
    if (token) out = out.split(token).join('[staging]');
  }
  return out;
}

export function lhciThrottling(profile) {
  const row = TABLE.throttle[profile];
  return {
    rttMs: row.rttMs,
    throughputKbps: row.throughputKbps,
    requestLatencyMs: row.rttMs * TABLE.throttle.latencyFactor,
    downloadThroughputKbps: row.throughputKbps,
    uploadThroughputKbps: row.uploadThroughputKbps,
    cpuSlowdownMultiplier: row.cpu,
  };
}

export function lhciAssertions(profile, impossible) {
  const cap = (value) => (impossible ? 1 : value);
  const median = (value) => [
    'error',
    { maxNumericValue: cap(value), aggregationMethod: 'median' },
  ];
  if (profile === 'slow4g') {
    const row = TABLE.scores.slow4g;
    return {
      'largest-contentful-paint': median(row.lcp),
      'cumulative-layout-shift': median(row.cls),
      'total-blocking-time': median(row.tbt),
      'server-response-time': median(row.serverResponse),
    };
  }
  const row = TABLE.scores.j26;
  return {
    'largest-contentful-paint': median(row.lcp),
    interactive: median(row.interactive),
  };
}

export function shouldMeasure(eventName, state, environment, ref) {
  if (eventName === 'workflow_dispatch') return true;
  return (
    eventName === 'deployment_status' &&
    state === 'success' &&
    String(environment).toLowerCase() !== 'production' &&
    (ref === 'develop' || ref === 'refs/heads/develop')
  );
}

export function evaluateAggregate(input) {
  if (
    !shouldMeasure(
      input.eventName,
      input.state,
      input.environment,
      input.deployRef,
    )
  ) {
    return { ok: true, skip: true, reason: 'skip' };
  }
  for (const id of ['lighthouse', 'playwright']) {
    if (input[id] !== 'success') {
      return {
        ok: false,
        skip: false,
        reason: `${id} is ${input[id]}, required success`,
      };
    }
  }
  return { ok: true, skip: false, reason: 'ok' };
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const result = evaluateAggregate({
    eventName: process.env.EVENT_NAME ?? '',
    state: process.env.DEPLOY_STATE ?? '',
    environment: process.env.DEPLOY_ENV ?? '',
    deployRef: process.env.DEPLOY_REF ?? '',
    lighthouse: process.env.LIGHTHOUSE_RESULT ?? '',
    playwright: process.env.PLAYWRIGHT_RESULT ?? '',
  });
  if (result.skip || result.ok) {
    process.stdout.write(`${result.reason}\n`);
    process.exit(0);
  }
  process.stderr.write(`${result.reason}\n`);
  process.exit(1);
}
