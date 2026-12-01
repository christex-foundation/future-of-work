import { randomUUID } from 'crypto';

import logger from '@/lib/server/log';

import { RedisUnavailableError } from './rate-limit-unavailable';
import { redis } from './redis';

interface RedisLockOptions {
  readonly ttlSeconds?: number;
}

export class LockNotAcquiredError extends Error {
  public constructor(key: string) {
    super(`Failed to acquire Redis lock for key="${key}"`);
    this.name = 'LockNotAcquiredError';
  }
}

export async function withRedisLock<TResult>(
  key: string,
  callback: () => Promise<TResult>,
  options?: RedisLockOptions,
): Promise<TResult> {
  const ttlSeconds = options?.ttlSeconds ?? 300;
  const token = randomUUID();
  let acquired: 'OK' | null;
  try {
    acquired = await redis.set(key, token, { nx: true, ex: ttlSeconds });
  } catch {
    throw new RedisUnavailableError();
  }

  if (acquired !== 'OK') {
    throw new LockNotAcquiredError(key);
  }

  try {
    return await callback();
  } finally {
    try {
      const currentToken = await redis.get<string>(key);
      if (currentToken === token) {
        await redis.del(key);
      }
    } catch (releaseError) {
      logger.error(
        `Failed to release Redis lock for key="${key}"`,
        releaseError,
      );
    }
  }
}
