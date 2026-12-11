import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  isEuSentryDsn,
  scrubSentryBreadcrumb,
  scrubSentryEvent,
  SENTRY_TRACES_SAMPLE_RATE,
  stripUrlQuery,
} from './sentry-scrub';
import { initSentryServer } from './sentry-server';

const EU_DSN = 'https://public@o1.ingest.de.sentry.io/1';
const EMAIL = 'ada@example.com';
// Join at runtime so the file never contains a JWT-shaped literal for gitleaks.
const JWT =
  'eyJ' +
  'hbGciOiJIUzI1NiJ9' +
  '.' +
  'eyJ' +
  'zdWIiOiJ0ZXN0LXVzZXIifQ' +
  '.' +
  'signatureplaceholder';
const WALLET = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const PAGE_WITH_QUERY = `https://app.example/listing?email=${EMAIL}&token=${JWT}`;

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

describe('stripUrlQuery', () => {
  it('drops the query string from an absolute URL', () => {
    expect(stripUrlQuery(PAGE_WITH_QUERY)).toBe('https://app.example/listing');
  });
});

describe('scrubSentryEvent personal data', () => {
  it.each([
    {
      name: 'emails',
      event: { message: `failed for ${EMAIL}` },
      forbidden: EMAIL,
    },
    {
      name: 'tokens',
      event: { message: `Bearer secret-token-value ${JWT}` },
      forbidden: ['Bearer secret-token-value', JWT, 'eyJhbGciOi'],
    },
    {
      name: 'cookies',
      event: {
        request: {
          cookies: { session: 'secret-session' },
          headers: { cookie: 'session=secret-session' },
        },
      },
      forbidden: 'secret-session',
    },
    {
      name: 'auth headers',
      event: {
        request: {
          headers: { Authorization: 'Bearer secret-token-value' },
        },
      },
      forbidden: 'secret-token-value',
    },
    {
      name: 'wallet addresses',
      event: { extra: { payout: WALLET } },
      forbidden: WALLET,
    },
    {
      name: 'query strings with personal data',
      event: {
        request: {
          url: PAGE_WITH_QUERY,
          query_string: `email=${EMAIL}`,
        },
        breadcrumbs: [{ data: { url: PAGE_WITH_QUERY } }],
      },
      forbidden: ['?', EMAIL, 'token='],
    },
  ])('[AC:PLT-25] removes $name', ({ event, forbidden }) => {
    const scrubbed = scrubSentryEvent(event);
    const raw = JSON.stringify(scrubbed);
    const needles = Array.isArray(forbidden) ? forbidden : [forbidden];
    for (const needle of needles) {
      expect(raw).not.toContain(needle);
    }
  });

  it('drops provider webhook signature and id headers from the Sentry event', () => {
    const signature = 'v1,deadbeefdeadbeefdeadbeefdeadbeef';
    const webhookSignature = 'v1,cafecafecafecafecafecafecafecafe';
    const svixId = 'msg_unit_svix_id';
    const webhookId = 'msg_unit_webhook_id';
    const scrubbed = scrubSentryEvent({
      request: {
        headers: {
          'svix-signature': signature,
          'webhook-signature': webhookSignature,
          'svix-id': svixId,
          'webhook-id': webhookId,
          'Svix-Signature': signature,
          'Webhook-Signature': webhookSignature,
          'Svix-Id': svixId,
          'Webhook-Id': webhookId,
          accept: 'application/json',
        },
      },
    });
    const raw = JSON.stringify(scrubbed);
    expect(raw).not.toContain(signature);
    expect(raw).not.toContain(webhookSignature);
    expect(raw).not.toContain(svixId);
    expect(raw).not.toContain(webhookId);
    expect(raw.toLowerCase()).not.toContain('svix-signature');
    expect(raw.toLowerCase()).not.toContain('webhook-signature');
    expect(raw.toLowerCase()).not.toContain('svix-id');
    expect(raw.toLowerCase()).not.toContain('webhook-id');
    expect(scrubbed.request?.headers?.accept).toBe('application/json');
  });

  it('[AC:PLT-25] keeps non-personal headers and user id', () => {
    const scrubbed = scrubSentryEvent({
      request: {
        headers: {
          Authorization: 'Bearer secret',
          accept: 'application/json',
        },
      },
      user: { email: EMAIL, ip_address: '203.0.113.9', id: 'user-1' },
    });
    expect(scrubbed.request?.headers?.accept).toBe('application/json');
    expect(scrubbed.request?.headers?.Authorization).toBeUndefined();
    expect(scrubbed.user?.email).toBeUndefined();
    expect(scrubbed.user?.ip_address).toBeUndefined();
    expect(scrubbed.user?.id).toBe('user-1');
  });

  it('[AC:PLT-25] drops request.env cookies and authorization', () => {
    const scrubbed = scrubSentryEvent({
      request: {
        env: {
          COOKIE: 'session=secret-session',
          HTTP_AUTHORIZATION: 'Bearer secret-token-value',
        },
      },
    });
    const raw = JSON.stringify(scrubbed);
    expect(raw).not.toContain('secret-session');
    expect(raw).not.toContain('secret-token-value');
    expect(raw).not.toContain('COOKIE');
    expect(raw).not.toContain('HTTP_AUTHORIZATION');
    expect(scrubbed.request?.env).toBeUndefined();
  });

  it('[AC:PLT-25] masks an email in contexts.trace.data.url', () => {
    const scrubbed = scrubSentryEvent({
      contexts: {
        trace: { data: { url: `https://app.example/listing?email=${EMAIL}` } },
      },
    });
    const raw = JSON.stringify(scrubbed);
    expect(raw).not.toContain(EMAIL);
    expect(raw).not.toContain('?');
  });

  it('[AC:PLT-25] masks an email in tags.email', () => {
    const scrubbed = scrubSentryEvent({
      tags: { email: EMAIL, release: '1' },
    });
    const raw = JSON.stringify(scrubbed);
    expect(raw).not.toContain(EMAIL);
    expect(scrubbed.tags).toEqual({ email: '[redacted]', release: '1' });
  });

  it('[AC:PLT-25] drops user.username', () => {
    const scrubbed = scrubSentryEvent({
      user: { id: 'user-1', username: EMAIL, name: EMAIL },
    });
    const raw = JSON.stringify(scrubbed);
    expect(raw).not.toContain(EMAIL);
    expect(scrubbed.user).toEqual({ id: 'user-1' });
    expect(scrubbed.user).not.toHaveProperty('username');
    expect(scrubbed.user).not.toHaveProperty('name');
  });

  it('[AC:PLT-25] redacts unknown extra string values', () => {
    const scrubbed = scrubSentryEvent({
      extra: { session: 'abc' },
    });
    expect(scrubbed.extra).toEqual({ session: '[redacted]' });
    expect(JSON.stringify(scrubbed)).not.toContain('abc');
  });

  it('[AC:PLT-25] drops request.data', () => {
    const scrubbed = scrubSentryEvent({
      request: {
        method: 'POST',
        data: { session: 'abc', body: 'secret-body' },
      },
    });
    expect(scrubbed.request).not.toHaveProperty('data');
    expect(scrubbed.request?.method).toBe('POST');
    const raw = JSON.stringify(scrubbed);
    expect(raw).not.toContain('abc');
    expect(raw).not.toContain('secret-body');
  });

  it('[AC:PLT-25] keeps extra numbers and booleans', () => {
    const scrubbed = scrubSentryEvent({
      extra: { count: 3, ok: false, session: 'abc' },
    });
    expect(scrubbed.extra).toEqual({
      count: 3,
      ok: false,
      session: '[redacted]',
    });
  });
});

describe('scrubSentryBreadcrumb', () => {
  it('[AC:PLT-25] masks emails and drops query strings', () => {
    const scrubbed = scrubSentryBreadcrumb({
      message: `lookup ${EMAIL}`,
      data: { url: PAGE_WITH_QUERY },
    });
    const raw = JSON.stringify(scrubbed);
    expect(raw).not.toContain(EMAIL);
    expect(raw).not.toContain('?');
    expect(scrubbed.message).toContain('[email]');
  });

  it('drops provider webhook signature and id headers from breadcrumb data', () => {
    const signature = 'v1,deadbeefdeadbeefdeadbeefdeadbeef';
    const webhookSignature = 'v1,cafecafecafecafecafecafecafecafe';
    const svixId = 'msg_unit_svix_id';
    const webhookId = 'msg_unit_webhook_id';
    const scrubbed = scrubSentryBreadcrumb({
      data: {
        headers: {
          'svix-signature': signature,
          'webhook-signature': webhookSignature,
          'svix-id': svixId,
          'webhook-id': webhookId,
          accept: 'application/json',
        },
      },
    });
    const raw = JSON.stringify(scrubbed);
    expect(raw).not.toContain(signature);
    expect(raw).not.toContain(webhookSignature);
    expect(raw).not.toContain(svixId);
    expect(raw).not.toContain(webhookId);
    expect(raw.toLowerCase()).not.toContain('svix-signature');
    expect(raw.toLowerCase()).not.toContain('webhook-signature');
    expect(raw.toLowerCase()).not.toContain('svix-id');
    expect(raw.toLowerCase()).not.toContain('webhook-id');
    expect(
      (scrubbed.data as { headers?: Record<string, string> }).headers?.accept,
    ).toBe('application/json');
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
