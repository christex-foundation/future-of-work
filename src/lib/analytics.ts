// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { Survey } from 'posthog-js';

type AnalyticsMethod =
  | 'capture'
  | 'identify'
  | 'reset'
  | 'getActiveMatchingSurveys';

interface QueuedCall {
  readonly method: AnalyticsMethod;
  readonly args: readonly unknown[];
}

export interface AnalyticsClient {
  capture: (...args: unknown[]) => unknown;
  identify: (...args: unknown[]) => unknown;
  reset: (...args: unknown[]) => unknown;
  getActiveMatchingSurveys: (
    callback: (surveys: Survey[]) => void,
    forceReload?: boolean,
  ) => unknown;
  _isIdentified: () => boolean;
  get_distinct_id: () => string;
}

export interface LoadHooks {
  readonly isComplete: boolean;
  readonly onLoad: (callback: () => void) => void;
}

export interface AnalyticsQueue {
  readonly posthog: AnalyticsClient;
  readonly start: (hooks?: LoadHooks) => void;
}

const invoke = (
  client: AnalyticsClient,
  method: AnalyticsMethod,
  args: readonly unknown[],
): unknown => {
  const fn = client[method];
  if (typeof fn !== 'function') {
    return undefined;
  }
  return (fn as (...values: unknown[]) => unknown).apply(client, [...args]);
};

const browserHooks = (): LoadHooks | undefined => {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return undefined;
  }
  return {
    isComplete: document.readyState === 'complete',
    onLoad: (callback) => {
      window.addEventListener('load', callback, { once: true });
    },
  };
};

/**
 * Queues PostHog calls until {@link start} loads the real client after `load`.
 */
export const createAnalyticsQueue = (
  loadClient: () => Promise<AnalyticsClient>,
): AnalyticsQueue => {
  const queue: QueuedCall[] = [];
  let client: AnalyticsClient | undefined;
  let started = false;

  const enqueue = (
    method: AnalyticsMethod,
    args: readonly unknown[],
  ): unknown => {
    if (client) {
      return invoke(client, method, args);
    }
    queue.push({ method, args });
    return undefined;
  };

  const pendingIdentity = (): {
    readonly identified: boolean;
    readonly distinctId: string;
  } => {
    let identified = false;
    let distinctId = '';
    for (const call of queue) {
      if (call.method === 'identify') {
        identified = true;
        distinctId = String(call.args[0] ?? '');
      }
      if (call.method === 'reset') {
        identified = false;
        distinctId = '';
      }
    }
    return { identified, distinctId };
  };

  const flush = (next: AnalyticsClient): void => {
    client = next;
    const pending = queue.splice(0);
    for (const call of pending) {
      invoke(next, call.method, call.args);
    }
  };

  const posthog: AnalyticsClient = {
    capture: (...args) => enqueue('capture', args),
    identify: (...args) => enqueue('identify', args),
    reset: (...args) => enqueue('reset', args),
    getActiveMatchingSurveys: (...args) =>
      enqueue('getActiveMatchingSurveys', args),
    _isIdentified: () =>
      client ? client._isIdentified() : pendingIdentity().identified,
    get_distinct_id: () =>
      client ? client.get_distinct_id() : pendingIdentity().distinctId,
  };

  const start = (hooks?: LoadHooks): void => {
    if (started) {
      return;
    }
    started = true;
    const env = hooks ?? browserHooks();
    if (!env) {
      return;
    }
    const boot = (): void => {
      void loadClient().then(flush);
    };
    if (env.isComplete) {
      boot();
      return;
    }
    env.onLoad(boot);
  };

  return { posthog, start };
};

const analytics = createAnalyticsQueue(() =>
  import('./analytics-client-lazy').then((mod) => mod.loadAnalyticsClient()),
);

export const posthog = analytics.posthog;
export const startAnalytics = analytics.start;
export default posthog;
