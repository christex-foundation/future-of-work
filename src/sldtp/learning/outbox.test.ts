// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { enqueueOutbox, readOutbox } from './outbox';

const { store } = vi.hoisted(() => ({
  store: new Map<string, unknown>(),
}));

vi.mock('idb-keyval', () => ({
  get: async (key: string): Promise<unknown> => store.get(key),
  set: async (key: string, value: unknown): Promise<void> => {
    store.set(key, value);
  },
}));

describe('outbox', () => {
  beforeEach(() => {
    store.clear();
  });

  it('[AC:P14] stores an outbox entry in idb-keyval', async () => {
    const entry = {
      clientId: 'c1',
      type: 'lesson.complete',
      payload: { lessonId: 'l1' },
      at: '2026-12-08T00:00:00.000Z',
    };

    await enqueueOutbox(entry);

    expect(await readOutbox()).toEqual([entry]);
  });
});
