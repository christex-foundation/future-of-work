import type { Duration } from '@upstash/ratelimit';
import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

import logger from '@/lib/server/log';

import { createMemoryFixedWindowLimiter } from './memory-rate-limit';

const UPSTASH_REDIS_REST_URL = 'UPSTASH_REDIS_REST_URL';
const UPSTASH_REDIS_REST_TOKEN = 'UPSTASH_REDIS_REST_TOKEN';

const MAX_CACHE_ENTRIES = 1_000;

export interface RedisEnvInput {
  readonly url: string | undefined;
  readonly token: string | undefined;
}

export type RedisMode =
  | {
      readonly kind: 'upstash';
      readonly url: string;
      readonly token: string;
    }
  | { readonly kind: 'memory' }
  | {
      readonly kind: 'misconfigured';
      readonly missing:
        | typeof UPSTASH_REDIS_REST_URL
        | typeof UPSTASH_REDIS_REST_TOKEN;
    };

export interface TtlCache {
  get<TValue = string>(key: string): Promise<TValue | null>;
  set(
    key: string,
    value: string,
    options: { readonly nx: true; readonly ex: number },
  ): Promise<'OK' | null>;
  del(key: string): Promise<number>;
}

export type UnavailablePolicy = 'deny' | 'allow';

export interface RateLimiter {
  readonly onUnavailable: UnavailablePolicy;
  limit(identifier: string): Promise<{
    readonly success: boolean;
    readonly limit: number;
    readonly remaining: number;
    readonly reset: number;
  }>;
}

interface CacheEntry {
  readonly value: string;
  readonly expiresAt: number;
}

type RedisBackend =
  | { readonly kind: 'upstash'; readonly client: Redis }
  | { readonly kind: 'memory' };

export function resolveRedisMode(input: RedisEnvInput): RedisMode {
  const url = present(input.url);
  const token = present(input.token);
  if (url !== undefined && token !== undefined) {
    return { kind: 'upstash', url, token };
  }
  if (url === undefined && token === undefined) {
    return { kind: 'memory' };
  }
  return {
    kind: 'misconfigured',
    missing:
      url === undefined ? UPSTASH_REDIS_REST_URL : UPSTASH_REDIS_REST_TOKEN,
  };
}

export function createRateLimiter(options: {
  readonly tokens: number;
  readonly window: Duration;
  readonly prefix: string;
  readonly onUnavailable?: UnavailablePolicy;
}): RateLimiter {
  const onUnavailable = options.onUnavailable ?? 'deny';
  const limiter =
    backend.kind === 'upstash'
      ? new Ratelimit({
          redis: backend.client,
          limiter: Ratelimit.fixedWindow(options.tokens, options.window),
          analytics: true,
          prefix: options.prefix,
        })
      : createMemoryFixedWindowLimiter({
          limit: options.tokens,
          window: options.window,
          prefix: options.prefix,
        });
  return {
    onUnavailable,
    limit: (identifier) => limiter.limit(identifier),
  };
}

const MEMORY_WARNING_KEY = '__futureOfWorkRedisMemoryWarning';

function warnInMemoryFallbackOncePerProcess(): void {
  const store = globalThis as typeof globalThis & Record<string, boolean>;
  if (store[MEMORY_WARNING_KEY] === true) {
    return;
  }
  store[MEMORY_WARNING_KEY] = true;
  logger.warn(
    'Upstash Redis is not configured. Using in-memory cache and rate limits for this process. Restore Upstash after launch.',
  );
}

function present(value: string | undefined): string | undefined {
  if (value === undefined || value.length === 0) {
    return undefined;
  }
  return value;
}

function createMemoryCache(): TtlCache {
  const entries = new Map<string, CacheEntry>();

  function read(key: string, now: number): string | null {
    const entry = entries.get(key);
    if (entry === undefined) {
      return null;
    }
    if (entry.expiresAt <= now) {
      entries.delete(key);
      return null;
    }
    return entry.value;
  }

  function evictUntilFit(now: number): void {
    for (const [key, entry] of entries) {
      if (entry.expiresAt <= now) {
        entries.delete(key);
      }
    }
    while (entries.size >= MAX_CACHE_ENTRIES) {
      let oldestKey: string | undefined;
      let oldestExpiry = Number.POSITIVE_INFINITY;
      for (const [key, entry] of entries) {
        if (entry.expiresAt < oldestExpiry) {
          oldestExpiry = entry.expiresAt;
          oldestKey = key;
        }
      }
      if (oldestKey === undefined) {
        return;
      }
      entries.delete(oldestKey);
    }
  }

  return {
    async get<TValue = string>(key: string): Promise<TValue | null> {
      const value = read(key, Date.now());
      if (value === null) {
        return null;
      }
      return value as TValue;
    },
    async set(key, value, options) {
      const now = Date.now();
      if (read(key, now) !== null) {
        return null;
      }
      evictUntilFit(now);
      entries.set(key, {
        value,
        expiresAt: now + options.ex * 1000,
      });
      return 'OK';
    },
    async del(key) {
      const existed = read(key, Date.now()) !== null;
      entries.delete(key);
      return existed ? 1 : 0;
    },
  };
}

function adaptUpstash(client: Redis): TtlCache {
  return {
    async get<TValue = string>(key: string): Promise<TValue | null> {
      return client.get<TValue>(key);
    },
    async set(key, value, options) {
      const result = await client.set(key, value, {
        nx: true,
        ex: options.ex,
      });
      if (result === 'OK') {
        return 'OK';
      }
      return null;
    },
    async del(key) {
      return client.del(key);
    },
  };
}

const mode = resolveRedisMode({
  url: process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.UPSTASH_REDIS_REST_TOKEN,
});

if (mode.kind === 'misconfigured') {
  throw new Error(
    `Upstash Redis is misconfigured: ${mode.missing} is unset. Set both ${UPSTASH_REDIS_REST_URL} and ${UPSTASH_REDIS_REST_TOKEN}, or neither.`,
  );
}

const appEnv = process.env.APP_ENV;
if (
  mode.kind === 'memory' &&
  (appEnv === 'staging' || appEnv === 'production')
) {
  throw new Error(
    `Upstash Redis is required when APP_ENV is ${appEnv}. Set both ${UPSTASH_REDIS_REST_URL} and ${UPSTASH_REDIS_REST_TOKEN}.`,
  );
}

// In-memory fallback for development, test, and preview only.
const backend: RedisBackend =
  mode.kind === 'upstash'
    ? {
        kind: 'upstash',
        client: new Redis({ url: mode.url, token: mode.token }),
      }
    : { kind: 'memory' };

if (backend.kind === 'memory') {
  warnInMemoryFallbackOncePerProcess();
}

export const redis: TtlCache =
  backend.kind === 'upstash'
    ? adaptUpstash(backend.client)
    : createMemoryCache();
