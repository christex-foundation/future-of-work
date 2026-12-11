// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { createRequire } from 'node:module';
import type { ReactNode } from 'react';
import { act, createElement, useCallback, useEffect, useState } from 'react';
import type { Root } from 'react-dom/client';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const { JSDOM } = require(
  require.resolve('jsdom', {
    paths: [require.resolve('isomorphic-dompurify')],
  }),
) as typeof import('jsdom');

const dom = new JSDOM('<!doctype html><html><body></body></html>', {
  url: 'http://localhost/',
  pretendToBeVisual: true,
});
const { window } = dom;
Object.defineProperty(globalThis, 'window', {
  value: window,
  configurable: true,
  writable: true,
});
Object.defineProperty(globalThis, 'document', {
  value: window.document,
  configurable: true,
  writable: true,
});
Object.defineProperty(globalThis, 'navigator', {
  value: window.navigator,
  configurable: true,
  writable: true,
});
globalThis.HTMLElement = window.HTMLElement;
globalThis.Element = window.Element;
globalThis.Node = window.Node;
globalThis.MouseEvent = window.MouseEvent;
globalThis.MutationObserver = window.MutationObserver;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const usePrivyMock = vi.fn();

vi.mock('@privy-io/react-auth', () => ({
  PrivyProvider: ({ children }: { readonly children: ReactNode }) => children,
  usePrivy: (): ReturnType<typeof usePrivyMock> => usePrivyMock(),
}));

vi.mock('@solana/kit', () => ({
  createSolanaRpc: vi.fn(() => ({})),
  createSolanaRpcSubscriptions: vi.fn(() => ({})),
}));

const privyTreeLazy = vi.hoisted(() => {
  let resolvePrivyTree: ((mod: { PrivyTree: unknown }) => void) | null = null;
  return {
    takeResolve: (): ((mod: { PrivyTree: unknown }) => void) | null =>
      resolvePrivyTree,
    loadPrivyTree: (): Promise<{ PrivyTree: unknown }> =>
      new Promise((resolve) => {
        resolvePrivyTree = resolve;
      }),
  };
});

vi.mock('./privy-tree-lazy', () => ({
  loadPrivyTree: privyTreeLazy.loadPrivyTree,
}));

import { resetPrivyClientFlags } from './auth-facade';
import { AuthFacadeProvider } from './auth-facade-provider';
import { PrivyTree } from './privy-tree';
import type { AuthFacadeSession } from './use-auth';
import { useAuth, useRestorePendingLogin } from './use-auth';

function MockPrivyTree({
  children,
  onSessionChange,
}: {
  readonly children: ReactNode;
  readonly onSessionChange: (session: AuthFacadeSession) => void;
}) {
  useEffect(() => {
    onSessionChange({
      authenticated: false,
      ready: true,
      logout: async (): Promise<void> => {},
    });
  }, [onSessionChange]);
  return children;
}

function render(node: ReactNode): { readonly container: HTMLDivElement } {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  act(() => {
    root.render(node);
  });
  rendered.push({ container, root });
  return { container };
}

const rendered: Array<{ container: HTMLDivElement; root: Root }> = [];

afterEach(() => {
  for (const entry of rendered.splice(0)) {
    act(() => {
      entry.root.unmount();
    });
    entry.container.remove();
  }
  resetPrivyClientFlags();
});

describe('Privy session bridge', () => {
  it('does not loop when usePrivy returns a new logout each render', () => {
    usePrivyMock.mockImplementation(() => ({
      authenticated: false,
      ready: true,
      logout: async (): Promise<void> => {},
    }));

    function Harness() {
      const [changes, setChanges] = useState(0);
      const onSessionChange = useCallback((_session: AuthFacadeSession) => {
        setChanges((n) => n + 1);
      }, []);
      return createElement(
        'div',
        null,
        createElement('span', { id: 'changes' }, String(changes)),
        createElement(PrivyTree, { onSessionChange }, 'child'),
      );
    }

    const { container } = render(createElement(Harness));
    const changes = Number(
      container.querySelector('#changes')?.textContent ?? 'NaN',
    );

    expect(changes).toBeGreaterThan(0);
    expect(changes).toBeLessThan(10);
    expect(container.textContent).toContain('child');
  });
});

describe('login intent before Privy mounts', () => {
  it('opens the dialog after the Privy tree mounts', async () => {
    let requestAuth: (() => void) | null = null;

    function LoginProbe() {
      const auth = useAuth();
      requestAuth = auth.requestAuth;
      const [isOpen, setIsOpen] = useState(false);
      const onOpen = useCallback((): void => {
        setIsOpen(true);
      }, []);
      useRestorePendingLogin(onOpen);
      return createElement(
        'div',
        null,
        createElement('button', { type: 'button' }, 'Login'),
        isOpen ? createElement('p', null, 'Continue with Email') : null,
      );
    }

    const { container } = render(
      createElement(AuthFacadeProvider, null, createElement(LoginProbe)),
    );

    expect(requestAuth).not.toBeNull();
    act(() => {
      requestAuth?.();
    });
    expect(container.textContent).not.toContain('Continue with Email');

    await act(async () => {
      await Promise.resolve();
    });
    const resolveTree = privyTreeLazy.takeResolve();
    expect(resolveTree).not.toBeNull();
    await act(async () => {
      resolveTree?.({ PrivyTree: MockPrivyTree });
      await Promise.resolve();
    });

    expect(container.textContent).toContain('Continue with Email');
  });
});
