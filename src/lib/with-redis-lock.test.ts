import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

interface LockModule {
  LockNotAcquiredError: new (key: string) => Error;
  withRedisLock<TResult>(
    key: string,
    callback: () => Promise<TResult>,
    options?: { readonly ttlSeconds?: number },
  ): Promise<TResult>;
}

async function loadLock(): Promise<LockModule> {
  return import('./with-redis-lock');
}

beforeEach(() => {
  vi.resetModules();
  process.env.APP_ENV = 'test';
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  Reflect.deleteProperty(globalThis, '__futureOfWorkRedisMemoryWarning');
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('withRedisLock in memory', () => {
  it('grants the lock, refuses a second caller, and releases it', async () => {
    const { LockNotAcquiredError, withRedisLock } = await loadLock();
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const held = withRedisLock(
      'locks:test',
      async () => {
        await gate;
        return 'held';
      },
      { ttlSeconds: 30 },
    );
    await Promise.resolve();

    await expect(
      withRedisLock('locks:test', async () => 'second'),
    ).rejects.toBeInstanceOf(LockNotAcquiredError);

    release();
    await expect(held).resolves.toBe('held');
    await expect(
      withRedisLock('locks:test', async () => 'after'),
    ).resolves.toBe('after');
  });

  it('lets a new caller take the lock after the TTL', async () => {
    const { withRedisLock } = await loadLock();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const held = withRedisLock(
      'locks:ttl',
      async () => {
        await gate;
        return 'old';
      },
      { ttlSeconds: 5 },
    );
    await Promise.resolve();
    vi.setSystemTime(new Date('2026-01-01T00:00:05.000Z'));

    await expect(
      withRedisLock('locks:ttl', async () => 'new', { ttlSeconds: 5 }),
    ).resolves.toBe('new');

    release();
    await expect(held).resolves.toBe('old');
  });
});
