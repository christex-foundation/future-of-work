import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fetchMock = vi.fn();

beforeEach(() => {
  vi.resetModules();
  process.env.APP_ENV = 'test';
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  Reflect.deleteProperty(globalThis, '__futureOfWorkRedisMemoryWarning');
  fetchMock.mockClear();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('ratelimit wiring', () => {
  it('rejects the 61st og metadata request from one client in a minute', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));

    const { ogMetadataRateLimiter } = await import('./ratelimit');
    const results: Array<
      Awaited<ReturnType<typeof ogMetadataRateLimiter.limit>>
    > = [];
    for (let attempt = 0; attempt < 61; attempt += 1) {
      results.push(await ogMetadataRateLimiter.limit('203.0.113.61'));
    }

    expect(results.slice(0, 60).every((result) => result.success)).toBe(true);
    expect(results[60]?.success).toBe(false);
    expect(results[60]?.remaining).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('enforces the support email window in memory when Upstash is unset', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));

    const { supportEmailRateLimiter } = await import('./ratelimit');
    const results: Array<
      Awaited<ReturnType<typeof supportEmailRateLimiter.limit>>
    > = [];
    for (let attempt = 0; attempt < 6; attempt += 1) {
      results.push(await supportEmailRateLimiter.limit('did:privy:abc'));
    }

    expect(results.slice(0, 5).every((result) => result.success)).toBe(true);
    expect(results[5]?.success).toBe(false);
    expect(results[5]?.remaining).toBe(0);
    expect(results[5]?.reset).toBe(Date.parse('2026-01-01T01:00:00.000Z'));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('enforces the listing-report window in memory when Upstash is unset', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));

    const { reportListingRateLimiter } = await import('./ratelimit');
    const results: Array<
      Awaited<ReturnType<typeof reportListingRateLimiter.limit>>
    > = [];
    for (let attempt = 0; attempt < 6; attempt += 1) {
      results.push(await reportListingRateLimiter.limit('ip:unknown'));
    }

    expect(results.slice(0, 5).every((result) => result.success)).toBe(true);
    expect(results[5]?.success).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('enforces the client-error window in memory when Upstash is unset', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));

    const { clientErrorRateLimiter } = await import('./ratelimit');
    const results: Array<
      Awaited<ReturnType<typeof clientErrorRateLimiter.limit>>
    > = [];
    for (let attempt = 0; attempt < 21; attempt += 1) {
      results.push(await clientErrorRateLimiter.limit('ip:unknown'));
    }

    expect(results.slice(0, 20).every((result) => result.success)).toBe(true);
    expect(results[20]?.success).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
