// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// P4 first-view transferred bytes. Playwright Chromium, CDP encodedDataLength.
import type { CDPSession, Page } from 'playwright';

/**
 * Same convention as `tests/acceptance/specs/p-first-view.spec.ts`:
 * `KB` / `KiB` in that file are 1024-byte kibibytes (`40 * 1024`, not 40_000).
 */
export const KIB = 1024;

/**
 * P4 ceilings. Total stays 220 * 1024 = 225_280. HTML / CSS / font use the
 * same 1024-byte `KB` as the acceptance spec. JS has no separate cap.
 */
export const P4_CEILINGS = {
  total: 220 * KIB,
  html: 40 * KIB,
  css: 30 * KIB,
  font: 90 * KIB,
} as const;

/** 400 kbps = 50_000 B/s. Matches the acceptance spec `KBPS_400`. */
export const FIRST_VIEW_DOWNLOAD_BPS = 50_000;
export const FIRST_VIEW_LATENCY_MS = 300;
export const FIRST_VIEW_SETTLE_MS = 750;

export type ByteCategory = 'html' | 'js' | 'css' | 'font' | 'image' | 'other';

export type LoadType =
  | 'script-tag'
  | 'on-mount'
  | 'prefetch'
  | 'preload'
  | 'third-party'
  | 'parser'
  | 'other';

export type FirstViewResource = {
  readonly url: string;
  readonly category: ByteCategory;
  readonly transferredBytes: number;
  readonly loadType: LoadType;
  readonly mime: string;
  readonly cdpType: string;
  readonly initiatorType: string;
  readonly initiatorUrl: string;
};

export type FirstViewBuckets = {
  readonly html: number;
  readonly js: number;
  readonly css: number;
  readonly font: number;
  readonly image: number;
  readonly other: number;
};

export type P4Verdict = {
  readonly pass: boolean;
  readonly failures: readonly string[];
  readonly htmlOk: boolean;
  readonly cssOk: boolean;
  readonly fontOk: boolean;
  readonly totalOk: boolean;
};

export type FirstViewMeasurement = {
  readonly url: string;
  readonly pageUrl: string;
  readonly httpStatus: number | undefined;
  readonly buckets: FirstViewBuckets;
  /** html + js + css + font + image. P4 counted bytes; `other` is out. */
  readonly total: number;
  /** Every finished transfer, including `other`. */
  readonly transferred: number;
  readonly verdict: P4Verdict;
  readonly resources: readonly FirstViewResource[];
};

export type DocumentHints = {
  readonly scriptSrc: ReadonlySet<string>;
  readonly preloadHref: ReadonlySet<string>;
  readonly prefetchHref: ReadonlySet<string>;
};

type NetworkRequestEvent = {
  readonly requestId?: string;
  readonly type?: string;
  readonly request?: { readonly url?: string };
  readonly initiator?: {
    readonly type?: string;
    readonly url?: string;
    readonly stack?: {
      readonly callFrames?: readonly { readonly url?: string }[];
    };
  };
};

type NetworkResponseEvent = {
  readonly requestId?: string;
  readonly type?: string;
  readonly response?: {
    readonly url?: string;
    readonly mimeType?: string;
    readonly status?: number;
  };
};

type NetworkFinishedEvent = {
  readonly requestId?: string;
  readonly encodedDataLength?: number;
};

type PendingRequest = {
  url: string;
  cdpType: string;
  mime: string;
  initiatorType: string;
  initiatorUrl: string;
  httpStatus: number | undefined;
  encoded: number | undefined;
};

const SCRIPT_OPEN = /<script\b([^>]*)>/gi;
const SRC_QUOTED = /\bsrc\s*=\s*(["'])([^"']+)\1/i;
const SRC_BARE = /\bsrc\s*=\s*([^\s>]+)/i;
const LINK_TAG = /<link\b([^>]*)>/gi;
const ATTR_QUOTED = /\b([a-zA-Z:-]+)\s*=\s*(["'])([^"']*)\2/g;
const ATTR_BARE = /\b([a-zA-Z:-]+)\s*=\s*([^\s>]+)/g;
const SKIP_PROTOCOLS = /^(?:data|blob|chrome-extension|about):/i;

const originOf = (url: string): string => {
  if (SKIP_PROTOCOLS.test(url)) return '';
  try {
    return new URL(url).origin;
  } catch {
    return '';
  }
};

const pathnameOf = (url: string): string => {
  try {
    return new URL(url, 'http://local.invalid').pathname;
  } catch {
    return url;
  }
};

const stripQuery = (url: string): string => url.replace(/[?#].*$/, '');

/**
 * Absolute URL without query or hash, for matching HTML `src` / `href`.
 */
export const normalizeAssetUrl = (url: string, base: string): string => {
  const trimmed = stripQuery(url.trim());
  if (trimmed === '') return '';
  try {
    return stripQuery(new URL(trimmed, base).href);
  } catch {
    return trimmed;
  }
};

const attrsOf = (raw: string): Record<string, string> => {
  const attrs: Record<string, string> = {};
  for (const match of raw.matchAll(ATTR_QUOTED)) {
    const name = match[1];
    const value = match[3];
    if (name !== undefined && value !== undefined) {
      attrs[name.toLowerCase()] = value;
    }
  }
  for (const match of raw.matchAll(ATTR_BARE)) {
    const name = match[1];
    const value = match[2];
    if (name === undefined || value === undefined) continue;
    const key = name.toLowerCase();
    if (attrs[key] === undefined)
      attrs[key] = value.replace(/^['"]|['"]$/g, '');
  }
  return attrs;
};

/**
 * Script `src` and prefetch/preload/modulepreload `href` from a document.
 */
export const parseDocumentHints = (
  html: string,
  baseUrl: string,
): DocumentHints => {
  const scriptSrc = new Set<string>();
  const preloadHref = new Set<string>();
  const prefetchHref = new Set<string>();
  if (html === '') return { scriptSrc, preloadHref, prefetchHref };
  for (const match of html.matchAll(SCRIPT_OPEN)) {
    const attrText = match[1] ?? '';
    const srcMatch = attrText.match(SRC_QUOTED) ?? attrText.match(SRC_BARE);
    if (!srcMatch) continue;
    const src = (srcMatch[2] ?? srcMatch[1] ?? '').trim();
    const normalized = normalizeAssetUrl(src, baseUrl);
    if (normalized) scriptSrc.add(normalized);
  }
  for (const match of html.matchAll(LINK_TAG)) {
    const attrs = attrsOf(match[1] ?? '');
    const rel = (attrs.rel ?? '').toLowerCase();
    const href = attrs.href;
    if (href === undefined) continue;
    const normalized = normalizeAssetUrl(href, baseUrl);
    if (!normalized) continue;
    if (rel.includes('prefetch')) prefetchHref.add(normalized);
    if (rel.includes('preload') || rel.includes('modulepreload')) {
      preloadHref.add(normalized);
    }
  }
  return { scriptSrc, preloadHref, prefetchHref };
};

export const categorizeResource = (input: {
  readonly cdpType: string;
  readonly mime: string;
  readonly url: string;
}): ByteCategory => {
  const type = input.cdpType.toLowerCase();
  const mime = input.mime.toLowerCase();
  const pathname = pathnameOf(input.url).toLowerCase();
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
    pathname.endsWith('.js') ||
    pathname.endsWith('.mjs')
  ) {
    return 'js';
  }
  if (type === 'image' || mime.startsWith('image/')) return 'image';
  return 'other';
};

export const classifyLoadType = (input: {
  readonly url: string;
  readonly pageUrl: string;
  readonly category: ByteCategory;
  readonly cdpType: string;
  readonly initiatorType: string;
  readonly hints: DocumentHints;
}): LoadType => {
  const pageOrigin = originOf(input.pageUrl);
  const resourceOrigin = originOf(input.url);
  if (
    resourceOrigin !== '' &&
    pageOrigin !== '' &&
    resourceOrigin !== pageOrigin
  ) {
    return 'third-party';
  }
  const normalized = stripQuery(input.url);
  if (input.category === 'js' && input.hints.scriptSrc.has(normalized)) {
    return 'script-tag';
  }
  const initiator = input.initiatorType.toLowerCase();
  const cdpType = input.cdpType.toLowerCase();
  if (cdpType === 'prefetch' || input.hints.prefetchHref.has(normalized)) {
    return 'prefetch';
  }
  if (initiator === 'preload' || input.hints.preloadHref.has(normalized)) {
    return 'preload';
  }
  if (input.category === 'js' && initiator === 'script') return 'on-mount';
  if (initiator === 'parser') return 'parser';
  if (input.category === 'js') return 'on-mount';
  return 'other';
};

export const bytesByLoadType = (
  resources: readonly FirstViewResource[],
): Readonly<Record<LoadType, number>> => {
  const out: Record<LoadType, number> = {
    'script-tag': 0,
    'on-mount': 0,
    prefetch: 0,
    preload: 0,
    'third-party': 0,
    parser: 0,
    other: 0,
  };
  for (const item of resources) {
    out[item.loadType] += item.transferredBytes;
  }
  return out;
};

export const emptyBuckets = (): FirstViewBuckets => ({
  html: 0,
  js: 0,
  css: 0,
  font: 0,
  image: 0,
  other: 0,
});

export const sumBuckets = (
  resources: readonly FirstViewResource[],
): FirstViewBuckets => {
  const buckets = {
    html: 0,
    js: 0,
    css: 0,
    font: 0,
    image: 0,
    other: 0,
  };
  for (const item of resources) {
    buckets[item.category] += item.transferredBytes;
  }
  return buckets;
};

/**
 * P4 counted bytes: HTML, JS, CSS, fonts, images. `other` is reported but
 * not in the 225_280 B ceiling.
 */
export const countedTotal = (buckets: FirstViewBuckets): number =>
  buckets.html + buckets.js + buckets.css + buckets.font + buckets.image;

export const transferredTotal = (buckets: FirstViewBuckets): number =>
  countedTotal(buckets) + buckets.other;

export const evaluateP4 = (buckets: FirstViewBuckets): P4Verdict => {
  const total = countedTotal(buckets);
  const htmlOk = buckets.html <= P4_CEILINGS.html;
  const cssOk = buckets.css <= P4_CEILINGS.css;
  const fontOk = buckets.font <= P4_CEILINGS.font;
  const totalOk = total <= P4_CEILINGS.total;
  const failures: string[] = [];
  if (!htmlOk) failures.push(`html ${buckets.html} > ${P4_CEILINGS.html}`);
  if (!cssOk) failures.push(`css ${buckets.css} > ${P4_CEILINGS.css}`);
  if (!fontOk) failures.push(`font ${buckets.font} > ${P4_CEILINGS.font}`);
  if (!totalOk) failures.push(`total ${total} > ${P4_CEILINGS.total}`);
  return {
    pass: failures.length === 0,
    failures,
    htmlOk,
    cssOk,
    fontOk,
    totalOk,
  };
};

export const topResources = (
  resources: readonly FirstViewResource[],
  limit: number,
): readonly FirstViewResource[] =>
  [...resources]
    .sort((a, b) => b.transferredBytes - a.transferredBytes)
    .slice(0, limit);

const initiatorUrlOf = (event: NetworkRequestEvent): string => {
  const stackUrl = event.initiator?.stack?.callFrames?.[0]?.url;
  if (typeof stackUrl === 'string' && stackUrl !== '') return stackUrl;
  const url = event.initiator?.url;
  return typeof url === 'string' ? url : '';
};

const decodeBody = (raw: unknown): string => {
  if (!raw || typeof raw !== 'object') return '';
  const body = 'body' in raw ? raw.body : undefined;
  const base64 = 'base64Encoded' in raw ? raw.base64Encoded : false;
  if (typeof body !== 'string') return '';
  if (base64 === true) {
    return Buffer.from(body, 'base64').toString('utf8');
  }
  return body;
};

const applyThrottle = async (session: CDPSession): Promise<void> => {
  await session.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: FIRST_VIEW_LATENCY_MS,
    downloadThroughput: FIRST_VIEW_DOWNLOAD_BPS,
    uploadThroughput: FIRST_VIEW_DOWNLOAD_BPS,
  });
};

/**
 * Navigate `page` to `url` and return P4 first-view transferred bytes.
 * Throttles to 400 kbps / 300 ms and counts CDP `encodedDataLength` from
 * navigation until 750 ms after `load`. Pass a fresh Playwright page.
 */
export async function measureFirstViewBytes(
  page: Page,
  url: string,
): Promise<FirstViewMeasurement> {
  const session: CDPSession = await page.context().newCDPSession(page);
  await session.send('Network.enable');
  await applyThrottle(session);
  const pending = new Map<string, PendingRequest>();
  session.on('Network.requestWillBeSent', (event: NetworkRequestEvent) => {
    const id = event.requestId;
    if (id === undefined) return;
    const existing = pending.get(id);
    pending.set(id, {
      url: event.request?.url ?? existing?.url ?? '',
      cdpType: event.type ?? existing?.cdpType ?? '',
      mime: existing?.mime ?? '',
      initiatorType: event.initiator?.type ?? existing?.initiatorType ?? '',
      initiatorUrl: initiatorUrlOf(event) || (existing?.initiatorUrl ?? ''),
      httpStatus: existing?.httpStatus,
      encoded: existing?.encoded,
    });
  });
  session.on('Network.responseReceived', (event: NetworkResponseEvent) => {
    const id = event.requestId;
    if (id === undefined) return;
    const existing = pending.get(id);
    pending.set(id, {
      url: event.response?.url ?? existing?.url ?? '',
      cdpType: event.type ?? existing?.cdpType ?? '',
      mime: event.response?.mimeType ?? existing?.mime ?? '',
      initiatorType: existing?.initiatorType ?? '',
      initiatorUrl: existing?.initiatorUrl ?? '',
      httpStatus: event.response?.status ?? existing?.httpStatus,
      encoded: existing?.encoded,
    });
  });
  session.on('Network.loadingFinished', (event: NetworkFinishedEvent) => {
    const id = event.requestId;
    if (id === undefined) return;
    const existing = pending.get(id);
    if (existing === undefined) {
      pending.set(id, {
        url: '',
        cdpType: '',
        mime: '',
        initiatorType: '',
        initiatorUrl: '',
        httpStatus: undefined,
        encoded: event.encodedDataLength ?? 0,
      });
      return;
    }
    existing.encoded = event.encodedDataLength ?? 0;
  });
  try {
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForTimeout(FIRST_VIEW_SETTLE_MS);
    const pageUrl = page.url();
    let documentHtml = '';
    let httpStatus: number | undefined;
    for (const [requestId, row] of pending) {
      if (row.cdpType !== 'Document') continue;
      if (httpStatus === undefined) httpStatus = row.httpStatus;
      try {
        const raw = await session.send('Network.getResponseBody', {
          requestId,
        });
        documentHtml = decodeBody(raw);
        if (documentHtml !== '') break;
      } catch {
        documentHtml = '';
      }
    }
    const hints = parseDocumentHints(documentHtml, pageUrl);
    const resources: FirstViewResource[] = [];
    for (const row of pending.values()) {
      if (row.encoded === undefined) continue;
      const category = categorizeResource(row);
      resources.push({
        url: row.url,
        category,
        transferredBytes: row.encoded,
        loadType: classifyLoadType({
          url: row.url,
          pageUrl,
          category,
          cdpType: row.cdpType,
          initiatorType: row.initiatorType,
          hints,
        }),
        mime: row.mime,
        cdpType: row.cdpType,
        initiatorType: row.initiatorType,
        initiatorUrl: row.initiatorUrl,
      });
    }
    const buckets = sumBuckets(resources);
    return {
      url,
      pageUrl,
      httpStatus,
      buckets,
      total: countedTotal(buckets),
      transferred: transferredTotal(buckets),
      verdict: evaluateP4(buckets),
      resources,
    };
  } finally {
    await session.detach();
  }
}
