// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { APIRequestContext } from '@playwright/test';
import { request as playwrightRequest } from '@playwright/test';
import { targetBaseUrl } from './env';
import { wrapRequestContext } from './protection-bypass';

const CACHE_MAX_AGE_MS = 15 * 60 * 1000;

type SharedState<T> =
  | { readonly status: 'missing' }
  | { readonly status: 'error'; readonly error: Error }
  | { readonly status: 'ok'; readonly value: T };

type Persisted<T> =
  | { readonly status: 'ok'; readonly value: T }
  | { readonly status: 'error'; readonly message: string };

export interface SharedRun<T> {
  readonly load: (produce: () => Promise<T>) => Promise<void>;
  readonly require: () => T;
  readonly requireAsync: (produce: () => Promise<T>) => Promise<T>;
}

function runCachePath(name: string): string {
  return path.join(os.tmpdir(), `fow-run-${process.ppid}-${name}.json`);
}

function readRunCache<T>(name: string): T | undefined {
  const file = runCachePath(name);
  if (!existsSync(file)) {
    return undefined;
  }
  const ageMs = Date.now() - statSync(file).mtimeMs;
  if (ageMs > CACHE_MAX_AGE_MS) {
    return undefined;
  }
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as T;
  } catch {
    return undefined;
  }
}

function writeRunCache(name: string, value: unknown): void {
  writeFileSync(runCachePath(name), JSON.stringify(value));
}

/**
 * One measurement shared by several AC tests. Playwright starts a new
 * worker after a failed test, so the value is also written under
 * `$TMP/fow-run-<ppid>-<name>.json` (ignored after 15 minutes). A
 * produce error is stored and rethrown from {@link SharedRun.require}
 * so Tick records a failure, not a skip.
 */
export function createSharedRun<T>(name: string): SharedRun<T> {
  let state: SharedState<T> = { status: 'missing' };

  const applyCache = (): boolean => {
    const cached = readRunCache<Persisted<T>>(name);
    if (cached === undefined) {
      return false;
    }
    if (cached.status === 'error') {
      state = { status: 'error', error: new Error(cached.message) };
      return true;
    }
    state = { status: 'ok', value: cached.value };
    return true;
  };

  const capture = async (produce: () => Promise<T>): Promise<void> => {
    if (state.status !== 'missing') {
      return;
    }
    if (applyCache()) {
      return;
    }
    try {
      const value = await produce();
      state = { status: 'ok', value };
      writeRunCache(name, { status: 'ok', value });
    } catch (error) {
      const next = error instanceof Error ? error : new Error(String(error));
      state = { status: 'error', error: next };
      writeRunCache(name, { status: 'error', message: next.message });
    }
  };

  const requireValue = (): T => {
    if (state.status === 'missing') {
      applyCache();
    }
    if (state.status === 'ok') {
      return state.value;
    }
    if (state.status === 'error') {
      throw state.error;
    }
    throw new Error(`${name} did not run`);
  };

  return {
    load: capture,
    require: requireValue,
    requireAsync: async (produce: () => Promise<T>): Promise<T> => {
      await capture(produce);
      return requireValue();
    },
  };
}

export async function withTargetRequest<T>(
  fn: (request: APIRequestContext) => Promise<T>,
): Promise<T> {
  const baseURL = targetBaseUrl();
  const raw = await playwrightRequest.newContext({ baseURL });
  try {
    return await fn(wrapRequestContext(raw, baseURL));
  } finally {
    await raw.dispose();
  }
}
