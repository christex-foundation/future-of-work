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
    mounted: false,
    logout: async (): Promise<void> => {},
    requestAuth: (): void => {},
  }),
}));

vi.mock('next/router', () => ({
  useRouter: () => ({
    pathname: '/earn/404',
    asPath: '/earn/404',
    push: (): Promise<boolean> => Promise.resolve(true),
  }),
}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('@/lib/analytics', () => ({
  default: { capture: (): void => {} },
}));

vi.mock('@tanstack/react-query', () => ({
  useQuery: () => ({
    data: undefined,
    isLoading: false,
    error: null,
  }),
}));

vi.mock('@/features/auth/components/login-lazy', () => ({
  LoginLazy: (props: { readonly isOpen: boolean }) =>
    createElement(
      'div',
      { 'data-login': 'header', 'data-open': String(props.isOpen) },
      'login',
    ),
}));

import { Header, loadHeaderLogin } from '@/features/navbar/components/Header';
import { DesktopNavbar } from '@/features/navbar/components/DesktopNavbar';

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);

const STATIC_IMPORT =
  /import\s+(type\s+)?(?:[\s\S]*?from\s+)?['"]([^'"]+)['"]/g;

const HEAVY_FIRST_VIEW = new Set([
  'Login.tsx',
  'login-lazy.tsx',
  'WalletDrawer.tsx',
  'wallet-drawer-lazy.tsx',
  'CreditDrawer.tsx',
  'ReferralModal.tsx',
  'SearchModal.tsx',
  'BountySnackbar.tsx',
  'SponsorStageSnackbar.tsx',
  'ProUpgradeOverlay.tsx',
  'OutdatedBrowserWarning.tsx',
  'MobileDrawer.tsx',
  'UserMenu.tsx',
  'SupportFormDialog.tsx',
  'AuthWrapper.tsx',
  'DesktopNavbarUser.tsx',
  'MobileNavbarUser.tsx',
  'BottomBarUser.tsx',
  'user.ts',
  'credit.ts',
  'fetch-assets.ts',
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

describe('Header/Default intent loading', () => {
  const headerPath = path.join(
    root,
    'src/features/navbar/components/Header.tsx',
  );
  const defaultPath = path.join(root, 'src/layouts/Default.tsx');
  const desktopPath = path.join(
    root,
    'src/features/navbar/components/DesktopNavbar.tsx',
  );

  it('[AC:#372/A1] keeps Login, drawers, snackbars and SearchModal off first-view HTML', () => {
    const headerSource = readFileSync(headerPath, 'utf8');
    const defaultSource = readFileSync(defaultPath, 'utf8');

    expect(headerSource).not.toMatch(/next\/dynamic/);
    expect(defaultSource).not.toMatch(/next\/dynamic/);
    expect(headerSource).toMatch(
      /import\(['"]@\/features\/auth\/components\/login-lazy['"]\)/,
    );
    expect(headerSource).toMatch(
      /import\(['"]@\/features\/wallet\/components\/wallet-drawer-lazy['"]\)/,
    );
    expect(headerSource).toMatch(
      /import\(['"]@\/features\/search\/components\/SearchModal['"]\)/,
    );
    expect(headerSource).toMatch(/import\('\.\/BountySnackbar'\)/);
    expect(headerSource).toMatch(
      /import\(\s*['"]@\/features\/home\/components\/SponsorStage\/SponsorStageSnackbar['"]\s*\)/,
    );

    const graph = [
      ...walkFirstViewGraph(headerPath),
      ...walkFirstViewGraph(defaultPath),
    ];
    for (const file of graph) {
      expect(HEAVY_FIRST_VIEW, file).not.toContain(path.basename(file));
    }
  });

  it('[AC:#372/A3] login button triggers the lazy import and renders Login', async () => {
    const headerSource = readFileSync(headerPath, 'utf8');
    const desktopSource = readFileSync(desktopPath, 'utf8');

    expect(desktopSource).toMatch(/onLoginOpen\(\)/);
    expect(desktopSource).toMatch(/login_navbar/);
    expect(desktopSource).toMatch(/>\s*Login\s*</);
    expect(headerSource).toMatch(/onLoginOpen=\{openLogin\}/);
    expect(headerSource).toMatch(/loadHeaderLogin\(\)/);

    const View = await loadHeaderLogin();
    const html = renderToStaticMarkup(
      createElement(View, {
        isOpen: true,
        onClose: (): void => {},
        onOpen: (): void => {},
      }),
    );
    expect(html).toContain('data-login');
    expect(html).toContain('login');
    expect(html).toContain('data-open="true"');

    const firstView = renderToStaticMarkup(createElement(Header));
    expect(firstView).toContain('Login');
    expect(firstView).not.toContain('data-login');

    let loginOpened = false;
    const navbar = renderToStaticMarkup(
      createElement(DesktopNavbar, {
        onLoginOpen: (): void => {
          loginOpened = true;
        },
        onSearchOpen: (): void => {},
        onWalletOpen: (): void => {},
        onCreditOpen: (): void => {},
        onReferralOpen: (): void => {},
      }),
    );
    expect(navbar).toContain('Login');
    expect(loginOpened).toBe(false);
  });

  it('[AC:#372/A3] search, wallet and snackbars load only after their intent flags', () => {
    const headerSource = readFileSync(headerPath, 'utf8');
    expect(headerSource).toMatch(/if \(!isSearchOpen \|\| searchView\)/);
    expect(headerSource).toMatch(/if \(!isWalletOpen \|\| \(walletView/);
    expect(headerSource).toMatch(/if \(!showBountySnackbar/);
    expect(headerSource).toMatch(/if \(!showSponsorSnackbar/);
    expect(headerSource).toMatch(/asPath\.split\('\/'\)\[2\] === 'listings'/);
  });
});
