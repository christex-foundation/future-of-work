// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { describe, expect, it, vi } from 'vitest';

import { createAnalyticsQueue } from './analytics';
import type { AnalyticsClient } from './analytics';

const fakeClient = (): {
  readonly client: AnalyticsClient;
  readonly capture: ReturnType<typeof vi.fn>;
  readonly identify: ReturnType<typeof vi.fn>;
  readonly reset: ReturnType<typeof vi.fn>;
  readonly getActiveMatchingSurveys: ReturnType<typeof vi.fn>;
  readonly isIdentified: ReturnType<typeof vi.fn>;
  readonly distinctId: ReturnType<typeof vi.fn>;
} => {
  const capture = vi.fn();
  const identify = vi.fn();
  const reset = vi.fn();
  const getActiveMatchingSurveys = vi.fn();
  const isIdentified = vi.fn(() => true);
  const distinctId = vi.fn(() => 'user-1');
  return {
    capture,
    identify,
    reset,
    getActiveMatchingSurveys,
    isIdentified,
    distinctId,
    client: {
      capture,
      identify,
      reset,
      getActiveMatchingSurveys,
      _isIdentified: isIdentified,
      get_distinct_id: distinctId,
    } as unknown as AnalyticsClient,
  };
};

describe('createAnalyticsQueue', () => {
  it('queues capture before load and flushes in order after the client loads', async () => {
    const order: string[] = [];
    const { client, capture, identify, isIdentified, distinctId } =
      fakeClient();
    capture.mockImplementation(() => {
      order.push('capture');
    });
    identify.mockImplementation(() => {
      order.push('identify');
    });
    let resolveClient: ((value: AnalyticsClient) => void) | undefined;
    const loaded = new Promise<AnalyticsClient>((resolve) => {
      resolveClient = resolve;
    });
    const analytics = createAnalyticsQueue(() => loaded);
    let onLoad: (() => void) | undefined;

    analytics.posthog.capture('open_bounty');
    analytics.posthog.identify('user-1', { email: 'a@example.com' });
    expect(capture).not.toHaveBeenCalled();
    expect(analytics.posthog._isIdentified()).toBe(true);
    expect(analytics.posthog.get_distinct_id()).toBe('user-1');

    analytics.start({
      isComplete: false,
      onLoad: (callback) => {
        onLoad = callback;
      },
    });
    expect(onLoad).toBeTypeOf('function');
    onLoad?.();
    resolveClient?.(client);
    await loaded;
    await Promise.resolve();

    expect(identify).toHaveBeenCalledWith('user-1', {
      email: 'a@example.com',
    });
    expect(capture).toHaveBeenCalledWith('open_bounty');
    expect(order).toEqual(['capture', 'identify']);
    expect(analytics.posthog._isIdentified()).toBe(true);
    expect(analytics.posthog.get_distinct_id()).toBe('user-1');
    expect(isIdentified).toHaveBeenCalled();
    expect(distinctId).toHaveBeenCalled();

    analytics.posthog.capture('login_navbar');
    expect(capture).toHaveBeenLastCalledWith('login_navbar');
  });

  it('does not queue _isIdentified or get_distinct_id before load', async () => {
    const { client, capture, isIdentified, distinctId } = fakeClient();
    const analytics = createAnalyticsQueue(async () => client);

    expect(analytics.posthog._isIdentified()).toBe(false);
    expect(analytics.posthog.get_distinct_id()).toBe('');

    analytics.start({ isComplete: true, onLoad: () => undefined });
    await Promise.resolve();

    expect(isIdentified).toHaveBeenCalledTimes(0);
    expect(distinctId).toHaveBeenCalledTimes(0);
    expect(capture).not.toHaveBeenCalled();
  });

  it('lets logout reset a queued identify before the client loads', async () => {
    const { client, identify, reset } = fakeClient();
    const analytics = createAnalyticsQueue(async () => client);

    analytics.posthog.identify('user-1', { email: 'a@example.com' });
    expect(analytics.posthog._isIdentified()).toBe(true);
    expect(analytics.posthog.get_distinct_id()).toBe('user-1');

    if (analytics.posthog._isIdentified()) {
      analytics.posthog.reset();
    }
    expect(analytics.posthog._isIdentified()).toBe(false);
    expect(analytics.posthog.get_distinct_id()).toBe('');

    analytics.start({ isComplete: true, onLoad: () => undefined });
    await Promise.resolve();

    expect(identify).toHaveBeenCalledWith('user-1', {
      email: 'a@example.com',
    });
    expect(reset).toHaveBeenCalled();
  });

  it('queues getActiveMatchingSurveys until the client loads', async () => {
    const { client, getActiveMatchingSurveys } = fakeClient();
    const analytics = createAnalyticsQueue(async () => client);
    const callback = vi.fn();

    analytics.posthog.getActiveMatchingSurveys(callback, true);
    expect(getActiveMatchingSurveys).not.toHaveBeenCalled();

    analytics.start({ isComplete: true, onLoad: () => undefined });
    await Promise.resolve();

    expect(getActiveMatchingSurveys).toHaveBeenCalledWith(callback, true);
  });

  it('starts immediately when the document is already complete', async () => {
    const { client, capture } = fakeClient();
    const onLoad = vi.fn();
    const analytics = createAnalyticsQueue(async () => client);

    analytics.posthog.capture('open_project');
    analytics.start({ isComplete: true, onLoad });
    await Promise.resolve();

    expect(onLoad).not.toHaveBeenCalled();
    expect(capture).toHaveBeenCalledWith('open_project');
  });

  it('ignores a second start so the client loads once', async () => {
    const { client } = fakeClient();
    const loadClient = vi.fn(async () => client);
    const analytics = createAnalyticsQueue(loadClient);

    analytics.start({ isComplete: true, onLoad: () => undefined });
    analytics.start({ isComplete: true, onLoad: () => undefined });
    await Promise.resolve();

    expect(loadClient).toHaveBeenCalledTimes(1);
  });
});
