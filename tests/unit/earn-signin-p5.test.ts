// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

const requestAuth = vi.hoisted(() => vi.fn());

vi.mock('sonner', () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

vi.mock('@/features/auth/use-auth', () => ({
  useAuth: () => ({
    authenticated: false,
    ready: true,
    mounted: false,
    logout: async (): Promise<void> => {},
    requestAuth,
  }),
}));

vi.mock('@/features/auth/components/login-lazy', () => ({
  LoginLazy: () => createElement('div', { 'data-login': 'privy' }, 'login'),
}));

import {
  beginEarnSigninIntent,
  earnSigninShell,
  isEarnSigninStarted,
  isThirdPartyAuthRequest,
  resetEarnSigninStarted,
} from '@/features/auth/earn-signin-intent';
import SigninPage from '@/pages/earn/signin';

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);

const STATIC_IMPORT =
  /import\s+(type\s+)?(?:[\s\S]*?from\s+)?['"]([^'"]+)['"]/g;

const THIRD_PARTY_FILES = [
  'login-lazy.tsx',
  'Login.tsx',
  'EmailSignIn.tsx',
  'privy-tree.tsx',
  'privy-tree-lazy.ts',
  'privy.ts',
];

afterEach(() => {
  requestAuth.mockReset();
  resetEarnSigninStarted();
  vi.unstubAllGlobals();
});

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

describe('earn sign-in first view', () => {
  it('[AC:#120/P5] requests no Privy or WalletConnect module or origin before Sign in tap', () => {
    const pagePath = path.join(root, 'src/pages/earn/signin.tsx');
    const pageSource = readFileSync(pagePath, 'utf8');
    const originLog: string[] = [];
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      originLog.push(String(input));
      return Promise.reject(new Error('blocked'));
    });
    vi.stubGlobal('fetch', fetchMock);

    expect(pageSource).not.toMatch(/(from|require)\s*['"][^'"]*login-lazy['"]/);
    expect(pageSource).toMatch(
      /import\(['"]@\/features\/auth\/components\/login-lazy['"]\)/,
    );
    expect(isThirdPartyAuthRequest(pageSource)).toBe(false);
    expect(isThirdPartyAuthRequest('@privy-io/react-auth')).toBe(true);
    expect(isThirdPartyAuthRequest('https://auth.privy.io/api')).toBe(true);
    expect(isThirdPartyAuthRequest('https://verify.walletconnect.com')).toBe(
      true,
    );
    expect(
      isThirdPartyAuthRequest('/_next/static/chunks/pages/earn/signin.js'),
    ).toBe(false);

    const graph = walkFirstViewGraph(pagePath);
    for (const file of graph) {
      const base = path.basename(file);
      expect(THIRD_PARTY_FILES, file).not.toContain(base);
      if (base === 'earn-signin-intent.ts') {
        expect(collectStaticSpecs(readFileSync(file, 'utf8'))).toEqual([]);
        continue;
      }
      const source = readFileSync(file, 'utf8');
      expect(isThirdPartyAuthRequest(source), file).toBe(false);
    }

    expect(isEarnSigninStarted()).toBe(false);
    const html = renderToStaticMarkup(createElement(SigninPage));
    expect(html).toContain('Sign in');
    expect(html).not.toContain('Loading');
    expect(html).not.toContain('data-login');
    expect(requestAuth).not.toHaveBeenCalled();
    expect(originLog.filter(isThirdPartyAuthRequest)).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();

    beginEarnSigninIntent(requestAuth);
    expect(isEarnSigninStarted()).toBe(true);
    expect(requestAuth).toHaveBeenCalledOnce();
    expect(earnSigninShell(true, false)).toEqual({ kind: 'loading' });
    expect(earnSigninShell(true, true)).toEqual({ kind: 'login' });
  });

  it('shows loading on intent until the lazy login mounts', () => {
    expect(earnSigninShell(false, false)).toEqual({ kind: 'first-view' });
    expect(earnSigninShell(true, false)).toEqual({ kind: 'loading' });
    expect(earnSigninShell(false, true)).toEqual({ kind: 'login' });
  });
});
