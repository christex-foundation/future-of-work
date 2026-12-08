import type { Duration } from '@upstash/ratelimit';

const MAX_WINDOWS = 1_000;

const UNIT_MS = {
  ms: 1,
  s: 1_000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
} as const;

type Unit = keyof typeof UNIT_MS;

export interface FixedWindowDecision {
  readonly success: boolean;
  readonly limit: number;
  readonly remaining: number;
  readonly reset: number;
}

export interface MemoryFixedWindowLimiter {
  limit(identifier: string): Promise<FixedWindowDecision>;
}

interface WindowCount {
  count: number;
  readonly reset: number;
}

export function createMemoryFixedWindowLimiter(
  options: {
    readonly limit: number;
    readonly window: Duration;
    readonly prefix: string;
  },
  windows: Map<string, WindowCount> = new Map(),
): MemoryFixedWindowLimiter {
  const windowMs = parseWindow(options.window);

  return {
    async limit(identifier: string): Promise<FixedWindowDecision> {
      const now = Date.now();
      const bucket = Math.floor(now / windowMs);
      const reset = (bucket + 1) * windowMs;
      const key = `${options.prefix}:${identifier}:${bucket}`;

      for (const [storedKey, stored] of windows) {
        if (stored.reset <= now) {
          windows.delete(storedKey);
        }
      }

      const existing = windows.get(key);
      if (existing === undefined && windows.size >= MAX_WINDOWS) {
        let evictKey: string | undefined;
        let evictReset = Number.POSITIVE_INFINITY;
        for (const [storedKey, stored] of windows) {
          if (stored.reset < evictReset) {
            evictReset = stored.reset;
            evictKey = storedKey;
          }
        }
        if (evictKey !== undefined) {
          windows.delete(evictKey);
        }
      }

      const count = (existing?.count ?? 0) + 1;
      windows.set(key, { count, reset });
      const success = count <= options.limit;

      return {
        success,
        limit: options.limit,
        remaining: Math.max(0, options.limit - count),
        reset,
      };
    },
  };
}

function parseWindow(window: string): number {
  const match = /^(\d+)\s*(ms|s|m|h|d)$/.exec(window.trim());
  const amountText = match?.[1];
  const unit = match?.[2];
  if (amountText === undefined || !isUnit(unit)) {
    throw new Error(`Invalid rate limit window "${window}".`);
  }
  const amount = Number(amountText);
  if (amount <= 0) {
    throw new Error(`Invalid rate limit window "${window}".`);
  }
  return amount * UNIT_MS[unit];
}

function isUnit(value: string | undefined): value is Unit {
  return (
    value === 'ms' ||
    value === 's' ||
    value === 'm' ||
    value === 'h' ||
    value === 'd'
  );
}
