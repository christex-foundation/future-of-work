// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { get, set } from 'idb-keyval';

const OUTBOX_KEY = 'learn-outbox';

export type OutboxEntry = {
  readonly clientId: string;
  readonly type: string;
  readonly payload: unknown;
  readonly at: string;
};

export async function readOutbox(): Promise<readonly OutboxEntry[]> {
  const stored = await get<readonly OutboxEntry[]>(OUTBOX_KEY);
  return stored ?? [];
}

export async function enqueueOutbox(entry: OutboxEntry): Promise<void> {
  const current = await readOutbox();
  await set(OUTBOX_KEY, [...current, entry]);
}
