// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/features/auth/use-auth', () => ({
  useAuth: () => ({
    authenticated: false,
    ready: true,
  }),
}));

vi.mock('@/hooks/use-server-time', () => ({
  useServerTimeSync: () => ({ serverTime: () => 0 }),
}));

vi.mock('@/features/listings/hooks/useListingsFilterCount', () => ({
  useListingsFilterCount: () => ({
    data: undefined,
    isLoading: false,
  }),
}));

vi.mock('@/features/listings/hooks/useListings', () => ({
  useListings: () => ({
    data: undefined,
    isLoading: true,
    error: null,
  }),
}));

vi.mock('@/features/listings/hooks/useListingState', () => ({
  useListingState: () => ({
    activeTab: 'all',
    activeCategory: 'All',
    activeStatus: 'open',
    activeSortBy: 'Date',
    activeOrder: 'asc',
    handleTabChange: (): void => {},
    handleCategoryChange: (): void => {},
    handleSortChange: (): void => {},
  }),
}));

import { DaybreakAllListings } from '@/features/listings/components/DaybreakAllListings';
import { DaybreakBrowseHeader } from '@/features/listings/components/DaybreakBrowseHeader';

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);

const STATIC_IMPORT =
  /import\s+(type\s+)?(?:[\s\S]*?from\s+)?['"]([^'"]+)['"]/g;

const HEAVY_FIRST_VIEW = new Set([
  'ListingFilters.tsx',
  'ListingCard.tsx',
  'ListingTabs.tsx',
  'AddListingCard.tsx',
  'AnimateChangeInHeight.tsx',
  'HomepagePop.tsx',
  'ListingsSection.tsx',
]);

const collectStaticSpecs = (source: string): readonly string[] => {
  const specs: string[] = [];
  for (const match of source.matchAll(STATIC_IMPORT)) {
    if (match[1] !== undefined) {
      continue;
    }
    const spec = match[2];
    if (spec !== undefined) {
      specs.push(spec);
    }
  }
  return specs;
};

const resolveImport = (fromFile: string, spec: string): string | null => {
  if (spec.startsWith('@/')) {
    return path.join(root, 'src', spec.slice(2));
  }
  if (spec.startsWith('.')) {
    return path.resolve(path.dirname(fromFile), spec);
  }
  return null;
};

const withExtension = (resolved: string): string | null => {
  if (resolved.endsWith('.ts') || resolved.endsWith('.tsx')) {
    return resolved;
  }
  for (const ext of ['.ts', '.tsx']) {
    try {
      readFileSync(resolved + ext);
      return resolved + ext;
    } catch {}
  }
  return null;
};

const walkFirstViewGraph = (entry: string): readonly string[] => {
  const visited = new Set<string>();
  const queue = [entry];
  while (queue.length > 0) {
    const file = queue.pop();
    if (file === undefined || visited.has(file)) {
      continue;
    }
    visited.add(file);
    const source = readFileSync(file, 'utf8');
    for (const spec of collectStaticSpecs(source)) {
      const resolved = resolveImport(file, spec);
      if (resolved === null) {
        continue;
      }
      const withExt = withExtension(resolved);
      if (withExt !== null) {
        queue.push(withExt);
      }
    }
  }
  return [...visited];
};

const dynamicCall = (source: string, spec: string): string => {
  const start = source.indexOf(`import('${spec}')`);
  expect(start).toBeGreaterThanOrEqual(0);
  const from = source.lastIndexOf('const ', start);
  const until = source.indexOf(');', start);
  return source.slice(from, until + 2);
};

describe('/earn/all first-view JS', () => {
  const pagePath = path.join(root, 'src/pages/earn/all/index.tsx');
  const pageSource = readFileSync(pagePath, 'utf8');
  const boardPath = path.join(
    root,
    'src/features/listings/components/DaybreakAllListings.tsx',
  );

  it('[AC:#364/P1] lazy-loads the board and conversion popup off the page module', () => {
    expect(collectStaticSpecs(pageSource)).not.toEqual(
      expect.arrayContaining([
        '@/features/listings/components/ListingsSection',
        '@/features/listings/components/DaybreakAllListings',
        '@/features/listings/components/daybreak-all-listings-lazy',
        '@/features/conversion-popups/components/HomepagePop',
        '@/features/conversion-popups/components/homepage-pop-lazy',
      ]),
    );
    expect(pageSource).toMatch(
      /import\(['"]@\/features\/listings\/components\/daybreak-all-listings-lazy['"]\)/,
    );
    expect(pageSource).toMatch(
      /import\(['"]@\/features\/conversion-popups\/components\/homepage-pop-lazy['"]\)/,
    );

    const popup = dynamicCall(
      pageSource,
      '@/features/conversion-popups/components/homepage-pop-lazy',
    );
    expect(popup).toMatch(/ssr:\s*false/);

    const board = dynamicCall(
      pageSource,
      '@/features/listings/components/daybreak-all-listings-lazy',
    );
    expect(board).not.toMatch(/ssr:\s*false/);

    const boardLazyPath = path.join(
      root,
      'src/features/listings/components/daybreak-all-listings-lazy.tsx',
    );
    const boardLazy = readFileSync(boardLazyPath, 'utf8');
    const boardHop = dynamicCall(boardLazy, './DaybreakAllListings');
    expect(boardHop).not.toMatch(/ssr:\s*false/);

    const popupLazyPath = path.join(
      root,
      'src/features/conversion-popups/components/homepage-pop-lazy.tsx',
    );
    const popupLazy = readFileSync(popupLazyPath, 'utf8');
    const popupHop = dynamicCall(popupLazy, './HomepagePop');
    expect(popupHop).toMatch(/ssr:\s*false/);
  });

  it('[AC:#364/P1] keeps SEO tags on the page module', () => {
    expect(pageSource).toContain(
      'All Crypto Opportunities | Web3 Bounties & Jobs | Future of Work',
    );
    expect(pageSource).toMatch(/canonical=\{`\$\{getURL\(\)\}earn\/all\/`\}/);
  });

  it('[AC:#364/P1] keeps the board masthead and filters in SSR HTML', () => {
    const header = renderToStaticMarkup(
      createElement(DaybreakBrowseHeader, {
        activeTab: 'all',
        onTabChange: (): void => {},
        activeCategory: 'All',
        onCategoryChange: (): void => {},
        activeSortBy: 'Date',
        activeOrder: 'asc',
        onSortChange: (): void => {},
      }),
    );
    expect(header).toMatch(/own cover/);
    expect(header).toContain('Bounties');
    expect(header).toContain('Projects');
    expect(header).toContain('Freshest');
    expect(header).toContain('Biggest reward');
    expect(header).toContain('Most active');
    expect(header).toContain('Development');

    const board = renderToStaticMarkup(
      createElement(DaybreakAllListings, { potentialSession: false }),
    );
    expect(board).toMatch(/own cover/);
    expect(board).toContain('cover-mosaic');
  });

  it('[AC:#364/P1] keeps listing filters and the legacy card off the board first-view graph', () => {
    const graph = walkFirstViewGraph(boardPath);
    for (const file of graph) {
      expect(HEAVY_FIRST_VIEW, file).not.toContain(path.basename(file));
    }
    expect(
      graph.some((file) => file.endsWith('DaybreakBrowseHeader.tsx')),
    ).toBe(true);
    expect(graph.some((file) => file.endsWith('ListingCardSkeleton.tsx'))).toBe(
      true,
    );
  });
});
