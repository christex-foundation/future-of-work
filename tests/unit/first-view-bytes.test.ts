// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { describe, expect, it } from 'vitest';

import {
  lookupRatchet,
  parseBudgetsFile,
  totalCapForRoute,
} from '../../scripts/perf/budgets.ts';
import type { FirstViewResource } from '../../scripts/perf/first-view-bytes.ts';
import {
  P4_CEILINGS,
  categorizeResource,
  classifyLoadType,
  countedTotal,
  emptyBuckets,
  evaluateP4,
  parseDocumentHints,
  sumBuckets,
  topResources,
} from '../../scripts/perf/first-view-bytes.ts';

describe('P4 ceilings', () => {
  it('keeps the 220 KiB total at 225280 and uses 1024-byte KB for HTML/CSS/font', () => {
    expect(P4_CEILINGS.total).toBe(220 * 1024);
    expect(P4_CEILINGS.total).toBe(225_280);
    expect(P4_CEILINGS.html).toBe(40 * 1024);
    expect(P4_CEILINGS.css).toBe(30 * 1024);
    expect(P4_CEILINGS.font).toBe(90 * 1024);
  });

  it('does not put a JS cap on the P4 verdict', () => {
    const buckets = {
      html: 1_000,
      js: 500_000,
      css: 1_000,
      font: 1_000,
      image: 1_000,
      other: 0,
    };
    const verdict = evaluateP4(buckets);
    expect(verdict.failures.some((item) => item.startsWith('js '))).toBe(false);
    expect(verdict.totalOk).toBe(false);
  });
});

describe('categorizeResource', () => {
  it('classifies exclusively by CDP type, mime, then pathname', () => {
    expect(
      categorizeResource({
        cdpType: 'Document',
        mime: 'text/html',
        url: 'http://127.0.0.1/',
      }),
    ).toBe('html');
    expect(
      categorizeResource({
        cdpType: 'Stylesheet',
        mime: 'text/css',
        url: 'http://127.0.0.1/_next/static/css/a.css',
      }),
    ).toBe('css');
    expect(
      categorizeResource({
        cdpType: 'Font',
        mime: 'font/woff2',
        url: 'http://127.0.0.1/fonts/a.woff2',
      }),
    ).toBe('font');
    expect(
      categorizeResource({
        cdpType: 'Script',
        mime: 'application/javascript',
        url: 'http://127.0.0.1/_next/static/chunks/a.js',
      }),
    ).toBe('js');
    expect(
      categorizeResource({
        cdpType: 'Image',
        mime: 'image/webp',
        url: 'http://127.0.0.1/og.webp',
      }),
    ).toBe('image');
    expect(
      categorizeResource({
        cdpType: 'Fetch',
        mime: 'application/json',
        url: 'http://127.0.0.1/api/listings',
      }),
    ).toBe('other');
  });
});

describe('ratchet lookup', () => {
  it('returns the named total cap and the P4 default otherwise', () => {
    const budgets = parseBudgetsFile({
      mode: 'enforce',
      totalBytes: P4_CEILINGS.total,
      htmlBytes: P4_CEILINGS.html,
      cssBytes: P4_CEILINGS.css,
      fontBytes: P4_CEILINGS.font,
      forbiddenModules: [],
      routes: { '/': {}, '/earn/signin': {} },
      exceptions: [
        {
          route: '/',
          totalBytes: 308893,
          owner: 'Tech Lead - FoW',
          targetBytes: P4_CEILINGS.total,
          runs: [308893, 308893, 308893, 308893, 308893],
          _comment: 'Ratchet. Not a waiver.',
        },
      ],
    });
    expect(lookupRatchet(budgets.exceptions, '/')?.totalBytes).toBe(308893);
    expect(lookupRatchet(budgets.exceptions, '/earn/signin')).toBeUndefined();
    expect(totalCapForRoute(budgets, '/')).toBe(308893);
    expect(totalCapForRoute(budgets, '/earn/signin')).toBe(P4_CEILINGS.total);
  });
});

describe('countedTotal', () => {
  it('omits other from the P4 total', () => {
    expect(
      countedTotal({
        html: 10,
        js: 20,
        css: 30,
        font: 40,
        image: 50,
        other: 999,
      }),
    ).toBe(150);
  });
});

describe('evaluateP4', () => {
  it('passes at the ceilings and fails one byte over', () => {
    const atCap = {
      html: P4_CEILINGS.html,
      js: P4_CEILINGS.total - P4_CEILINGS.html - P4_CEILINGS.css - 1_000,
      css: P4_CEILINGS.css,
      font: 1_000,
      image: 0,
      other: 80_000,
    };
    expect(evaluateP4(atCap).pass).toBe(true);
    expect(
      evaluateP4({ ...emptyBuckets(), html: P4_CEILINGS.html + 1 }).htmlOk,
    ).toBe(false);
    expect(
      evaluateP4({ ...emptyBuckets(), css: P4_CEILINGS.css + 1 }).cssOk,
    ).toBe(false);
    expect(
      evaluateP4({ ...emptyBuckets(), font: P4_CEILINGS.font + 1 }).fontOk,
    ).toBe(false);
  });
});

describe('parseDocumentHints and classifyLoadType', () => {
  const pageUrl = 'http://127.0.0.1:3000/earn/all';
  const html = `
    <script src="/_next/static/chunks/main.js"></script>
    <link rel="prefetch" href="/_next/static/chunks/pages/earn.js">
    <link rel="preload" as="font" href="/fonts/a.woff2">
    <link rel="stylesheet" href="/_next/static/css/app.css">
  `;
  const hints = parseDocumentHints(html, pageUrl);

  it('reads script tags and prefetch links', () => {
    expect(
      hints.scriptSrc.has('http://127.0.0.1:3000/_next/static/chunks/main.js'),
    ).toBe(true);
    expect(
      hints.prefetchHref.has(
        'http://127.0.0.1:3000/_next/static/chunks/pages/earn.js',
      ),
    ).toBe(true);
    expect(hints.preloadHref.has('http://127.0.0.1:3000/fonts/a.woff2')).toBe(
      true,
    );
  });

  it('labels third-party before script-tag', () => {
    expect(
      classifyLoadType({
        url: 'https://res.cloudinary.com/demo/image/upload/a.webp',
        pageUrl,
        category: 'image',
        cdpType: 'Image',
        initiatorType: 'parser',
        hints,
      }),
    ).toBe('third-party');
  });

  it('labels HTML script src as script-tag', () => {
    expect(
      classifyLoadType({
        url: 'http://127.0.0.1:3000/_next/static/chunks/main.js',
        pageUrl,
        category: 'js',
        cdpType: 'Script',
        initiatorType: 'parser',
        hints,
      }),
    ).toBe('script-tag');
  });

  it('labels rel=prefetch as prefetch and rel=preload as preload', () => {
    expect(
      classifyLoadType({
        url: 'http://127.0.0.1:3000/_next/static/chunks/pages/earn.js',
        pageUrl,
        category: 'js',
        cdpType: 'Script',
        initiatorType: 'preload',
        hints,
      }),
    ).toBe('prefetch');
    expect(
      classifyLoadType({
        url: 'http://127.0.0.1:3000/fonts/a.woff2',
        pageUrl,
        category: 'font',
        cdpType: 'Font',
        initiatorType: 'preload',
        hints,
      }),
    ).toBe('preload');
  });

  it('labels script-initiated JS as on-mount', () => {
    expect(
      classifyLoadType({
        url: 'http://127.0.0.1:3000/_next/static/chunks/toaster.js',
        pageUrl,
        category: 'js',
        cdpType: 'Script',
        initiatorType: 'script',
        hints,
      }),
    ).toBe('on-mount');
  });
});

describe('sumBuckets and topResources', () => {
  const resources: readonly FirstViewResource[] = [
    {
      url: '/small.js',
      category: 'js',
      transferredBytes: 10,
      loadType: 'script-tag',
      mime: 'application/javascript',
      cdpType: 'Script',
      initiatorType: 'parser',
      initiatorUrl: '',
    },
    {
      url: '/big.js',
      category: 'js',
      transferredBytes: 50,
      loadType: 'on-mount',
      mime: 'application/javascript',
      cdpType: 'Script',
      initiatorType: 'script',
      initiatorUrl: '/main.js',
    },
    {
      url: '/app.css',
      category: 'css',
      transferredBytes: 20,
      loadType: 'parser',
      mime: 'text/css',
      cdpType: 'Stylesheet',
      initiatorType: 'parser',
      initiatorUrl: '',
    },
  ];

  it('sums by category and orders top resources by bytes', () => {
    expect(sumBuckets(resources)).toEqual({
      html: 0,
      js: 60,
      css: 20,
      font: 0,
      image: 0,
      other: 0,
    });
    expect(topResources(resources, 2).map((item) => item.url)).toEqual([
      '/big.js',
      '/app.css',
    ]);
  });
});
