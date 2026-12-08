import { afterEach, describe, expect, it, vi } from 'vitest';

import { createMemoryFixedWindowLimiter } from './memory-rate-limit';

afterEach(() => {
  vi.useRealTimers();
});

describe('in-memory fixed window', () => {
  it('allows the limit inside the window and resets on the next window', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
    const limiter = createMemoryFixedWindowLimiter({
      limit: 2,
      window: '10 s',
      prefix: 'test',
    });

    await expect(limiter.limit('alice')).resolves.toEqual({
      success: true,
      limit: 2,
      remaining: 1,
      reset: Date.parse('2026-01-01T00:00:10.000Z'),
    });
    await expect(limiter.limit('alice')).resolves.toEqual({
      success: true,
      limit: 2,
      remaining: 0,
      reset: Date.parse('2026-01-01T00:00:10.000Z'),
    });
    await expect(limiter.limit('alice')).resolves.toEqual({
      success: false,
      limit: 2,
      remaining: 0,
      reset: Date.parse('2026-01-01T00:00:10.000Z'),
    });

    vi.setSystemTime(new Date('2026-01-01T00:00:09.999Z'));
    await expect(limiter.limit('alice')).resolves.toMatchObject({
      success: false,
      remaining: 0,
    });

    vi.setSystemTime(new Date('2026-01-01T00:00:10.000Z'));
    await expect(limiter.limit('alice')).resolves.toEqual({
      success: true,
      limit: 2,
      remaining: 1,
      reset: Date.parse('2026-01-01T00:00:20.000Z'),
    });
  });

  it('shares the count when two instances use the same store', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
    const windows = new Map();
    const first = createMemoryFixedWindowLimiter(
      {
        limit: 2,
        window: '1 m',
        prefix: 'og',
      },
      windows,
    );
    const second = createMemoryFixedWindowLimiter(
      {
        limit: 2,
        window: '1 m',
        prefix: 'og',
      },
      windows,
    );

    await expect(first.limit('client')).resolves.toMatchObject({
      success: true,
      remaining: 1,
    });
    await expect(second.limit('client')).resolves.toMatchObject({
      success: true,
      remaining: 0,
    });
    await expect(first.limit('client')).resolves.toMatchObject({
      success: false,
      remaining: 0,
    });
  });

  it('does not share the count across separate stores', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
    const first = createMemoryFixedWindowLimiter({
      limit: 1,
      window: '1 m',
      prefix: 'og',
    });
    const second = createMemoryFixedWindowLimiter({
      limit: 1,
      window: '1 m',
      prefix: 'og',
    });

    await expect(first.limit('client')).resolves.toMatchObject({
      success: true,
    });
    await expect(second.limit('client')).resolves.toMatchObject({
      success: true,
    });
  });

  it('counts identifiers and prefixes separately', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
    const first = createMemoryFixedWindowLimiter({
      limit: 1,
      window: '1 m',
      prefix: 'one',
    });
    const second = createMemoryFixedWindowLimiter({
      limit: 1,
      window: '1 m',
      prefix: 'two',
    });

    await expect(first.limit('alice')).resolves.toMatchObject({
      success: true,
    });
    await expect(first.limit('alice')).resolves.toMatchObject({
      success: false,
    });
    await expect(first.limit('bob')).resolves.toMatchObject({ success: true });
    await expect(second.limit('alice')).resolves.toMatchObject({
      success: true,
    });
  });
});
