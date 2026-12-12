import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { RedisEnvInput, RedisMode, TtlCache } from './redis';

interface RedisModule {
  readonly redis: TtlCache;
  resolveRedisMode(input: RedisEnvInput): RedisMode;
}

const ENV_KEYS = [
  'UPSTASH_REDIS_REST_URL',
  'UPSTASH_REDIS_REST_TOKEN',
] as const;

const original: Record<string, string | undefined> = {
  UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
  UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN,
  APP_ENV: process.env.APP_ENV,
};

function clearEnv(): void {
  for (const key of ENV_KEYS) {
    delete process.env[key];
  }
  process.env.APP_ENV = 'test';
}

function restoreEnv(): void {
  for (const key of [...ENV_KEYS, 'APP_ENV'] as const) {
    const value = original[key];
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
}

async function loadRedis(): Promise<RedisModule> {
  return import('./redis');
}

beforeEach(async () => {
  vi.resetModules();
  clearEnv();
  Reflect.deleteProperty(globalThis, '__futureOfWorkRedisMemoryWarning');
  const { default: logger } = await import('@/lib/server/log');
  vi.spyOn(logger, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  restoreEnv();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('redis selection', () => {
  it('boots with an in-memory cache when neither Upstash variable is set', async () => {
    const redisModule = await loadRedis();
    const { default: logger } = await import('@/lib/server/log');

    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(String(vi.mocked(logger.warn).mock.calls[0]?.[0])).toMatch(
      /in-memory/,
    );
    await expect(
      redisModule.redis.set('lock', 'token-a', { nx: true, ex: 30 }),
    ).resolves.toBe('OK');
    await expect(
      redisModule.redis.set('lock', 'token-b', { nx: true, ex: 30 }),
    ).resolves.toBeNull();
    await expect(redisModule.redis.get('lock')).resolves.toBe('token-a');
    await expect(redisModule.redis.del('lock')).resolves.toBe(1);
    await expect(
      redisModule.redis.set('lock', 'token-b', { nx: true, ex: 30 }),
    ).resolves.toBe('OK');
  });

  it('warns once when the module evaluates twice in one process', async () => {
    const firstLogger = (await import('@/lib/server/log')).default;
    const firstWarn = vi.spyOn(firstLogger, 'warn');
    await loadRedis();
    expect(firstWarn).toHaveBeenCalledTimes(1);

    vi.resetModules();
    const secondLogger = (await import('@/lib/server/log')).default;
    const secondWarn = vi.spyOn(secondLogger, 'warn');
    await loadRedis();
    expect(secondWarn).not.toHaveBeenCalled();
  });

  it('treats empty Upstash variables as unset', async () => {
    process.env.UPSTASH_REDIS_REST_URL = '';
    process.env.UPSTASH_REDIS_REST_TOKEN = '';

    const redisModule = await loadRedis();

    await expect(
      redisModule.redis.set('lock', 'token-a', { nx: true, ex: 30 }),
    ).resolves.toBe('OK');
    const { default: logger } = await import('@/lib/server/log');
    expect(String(vi.mocked(logger.warn).mock.calls[0]?.[0])).toMatch(
      /in-memory/,
    );
  });

  it('boots in memory when APP_ENV is preview and Upstash is unset', async () => {
    process.env.APP_ENV = 'preview';

    const redisModule = await loadRedis();

    await expect(
      redisModule.redis.set('lock', 'token-a', { nx: true, ex: 30 }),
    ).resolves.toBe('OK');
  });

  const throwsWhenStagingUpstashUnset = async (): Promise<void> => {
    process.env.APP_ENV = 'staging';

    await expect(loadRedis()).rejects.toThrow(
      /required when APP_ENV is staging/,
    );
  };

  it(
    '[AC:I256-1] throws at load when APP_ENV is staging and Upstash is unset',
    throwsWhenStagingUpstashUnset,
  );
  it(
    '[AC:I256-5] throws at load when APP_ENV is staging and Upstash is unset',
    throwsWhenStagingUpstashUnset,
  );

  const throwsWhenProductionUpstashUnset = async (): Promise<void> => {
    process.env.APP_ENV = 'production';

    await expect(loadRedis()).rejects.toThrow(
      /required when APP_ENV is production/,
    );
  };

  it(
    '[AC:I256-1] throws at load when APP_ENV is production and Upstash is unset',
    throwsWhenProductionUpstashUnset,
  );
  it(
    '[AC:I256-5] throws at load when APP_ENV is production and Upstash is unset',
    throwsWhenProductionUpstashUnset,
  );

  it('throws at load when only UPSTASH_REDIS_REST_URL is set', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://example.upstash.io';

    await expect(loadRedis()).rejects.toThrow(
      /misconfigured: UPSTASH_REDIS_REST_TOKEN is unset/,
    );
  });

  it('throws at load when only UPSTASH_REDIS_REST_TOKEN is set', async () => {
    process.env.UPSTASH_REDIS_REST_TOKEN = 'token';

    await expect(loadRedis()).rejects.toThrow(
      /misconfigured: UPSTASH_REDIS_REST_URL is unset/,
    );
  });

  it('resolves the three env shapes without reading process.env itself', async () => {
    const { resolveRedisMode } = await loadRedis();

    expect(
      resolveRedisMode({
        url: 'https://example.upstash.io',
        token: 'token',
      }),
    ).toEqual({
      kind: 'upstash',
      url: 'https://example.upstash.io',
      token: 'token',
    });
    expect(resolveRedisMode({ url: undefined, token: undefined })).toEqual({
      kind: 'memory',
    });
    expect(resolveRedisMode({ url: '', token: '' })).toEqual({
      kind: 'memory',
    });
    expect(
      resolveRedisMode({
        url: 'https://example.upstash.io',
        token: undefined,
      }),
    ).toEqual({
      kind: 'misconfigured',
      missing: 'UPSTASH_REDIS_REST_TOKEN',
    });
    expect(resolveRedisMode({ url: undefined, token: 'token' })).toEqual({
      kind: 'misconfigured',
      missing: 'UPSTASH_REDIS_REST_URL',
    });
  });

  it('grants only one of two concurrent in-memory locks', async () => {
    const redisModule = await loadRedis();
    const results = await Promise.all([
      redisModule.redis.set('lock', 'token-a', { nx: true, ex: 30 }),
      redisModule.redis.set('lock', 'token-b', { nx: true, ex: 30 }),
    ]);

    expect(results.filter((result) => result === 'OK')).toHaveLength(1);
    expect(results.filter((result) => result === null)).toHaveLength(1);
  });

  it('keeps a configured client on Upstash when the request fails', async () => {
    process.env.APP_ENV = 'staging';
    process.env.UPSTASH_REDIS_REST_URL = 'https://example.upstash.io';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'token';
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('network down'));
    vi.stubGlobal('fetch', fetchMock);

    const redisModule = await loadRedis();

    await expect(
      redisModule.redis.set('lock', 'token-a', { nx: true, ex: 30 }),
    ).rejects.toThrow(/network down/);
    expect(fetchMock).toHaveBeenCalled();
    const { default: logger } = await import('@/lib/server/log');
    expect(
      vi
        .mocked(logger.warn)
        .mock.calls.some((call) => String(call[0]).includes('in-memory')),
    ).toBe(false);
  }, 20_000);

  it('drops an in-memory value when its TTL elapses', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));

    const redisModule = await loadRedis();

    await redisModule.redis.set('lock', 'token-a', { nx: true, ex: 10 });
    await expect(redisModule.redis.get('lock')).resolves.toBe('token-a');

    vi.setSystemTime(new Date('2026-01-01T00:00:10.000Z'));

    await expect(redisModule.redis.get('lock')).resolves.toBeNull();
    await expect(
      redisModule.redis.set('lock', 'token-b', { nx: true, ex: 10 }),
    ).resolves.toBe('OK');
  });
});
