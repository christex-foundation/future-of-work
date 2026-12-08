import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  isEuSentryDsn,
  scrubSentryEvent,
  SENTRY_TRACES_SAMPLE_RATE,
} from './sentry-scrub';
import { initSentryServer } from './sentry-server';

const EU_DSN = 'https://public@o1.ingest.de.sentry.io/1';

describe('isEuSentryDsn', () => {
  it('accepts only an ingest.de.sentry.io DSN', () => {
    expect(isEuSentryDsn(undefined)).toBe(false);
    expect(isEuSentryDsn('')).toBe(false);
    expect(isEuSentryDsn('not a url')).toBe(false);
    expect(isEuSentryDsn('https://public@o1.ingest.sentry.io/1')).toBe(false);
    expect(isEuSentryDsn(EU_DSN)).toBe(true);
    expect(isEuSentryDsn('https://public@ingest.de.sentry.io/1')).toBe(true);
  });
});

describe('scrubSentryEvent', () => {
  it('drops cookies, auth headers, ips, and email-like strings', () => {
    const scrubbed = scrubSentryEvent({
      message: 'failed for ada@example.com from 203.0.113.9',
      request: {
        cookies: { session: 'secret' },
        headers: {
          Authorization: 'Bearer secret',
          cookie: 'session=secret',
          'x-forwarded-for': '203.0.113.8',
          accept: 'application/json',
        },
      },
      user: {
        email: 'ada@example.com',
        ip_address: '203.0.113.9',
        id: 'user-1',
      },
      extra: { note: 'mail ada@example.com' },
      breadcrumbs: [{ message: 'lookup ada@example.com' }],
      exception: { values: [{ value: 'boom ada@example.com' }] },
    });

    const raw = JSON.stringify(scrubbed);
    expect(raw).not.toContain('ada@example.com');
    expect(raw).not.toContain('203.0.113');
    expect(raw).not.toContain('Bearer');
    expect(raw).not.toContain('session');
    expect(scrubbed.request?.cookies).toBeUndefined();
    expect(scrubbed.request?.headers?.accept).toBe('application/json');
    expect(scrubbed.request?.headers?.Authorization).toBeUndefined();
    expect(scrubbed.user?.email).toBeUndefined();
    expect(scrubbed.user?.ip_address).toBeUndefined();
    expect(scrubbed.user?.id).toBe('user-1');
    expect(scrubbed.message).toContain('[email]');
    expect(scrubbed.message).toContain('[ip]');
  });
});

describe('initSentryServer', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.SENTRY_DSN;
  });

  it('does not call fetch when SENTRY_DSN is unset', async () => {
    delete process.env.SENTRY_DSN;
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await initSentryServer();

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not call fetch for a non-EU DSN', async () => {
    process.env.SENTRY_DSN = 'https://public@o1.ingest.sentry.io/1';
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await initSentryServer();

    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('SENTRY_TRACES_SAMPLE_RATE', () => {
  it('stays low', () => {
    expect(SENTRY_TRACES_SAMPLE_RATE).toBeGreaterThan(0);
    expect(SENTRY_TRACES_SAMPLE_RATE).toBeLessThanOrEqual(0.05);
  });
});
