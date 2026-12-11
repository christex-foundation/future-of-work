// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { describe, expect, it } from 'vitest';

import { DEFAULT_BASE_URL } from '../support/env';
import {
  DEFAULT_MAX_REDIRECTS,
  PROTECTION_BYPASS_HEADER,
  protectionBypassHeadersFor,
  redirectHopMethodAndBody,
  shouldAttachProtectionBypass,
  wrapRequestContext,
} from '../support/protection-bypass';

const SECRET = 'bypass-secret-value';
const STAGING = DEFAULT_BASE_URL;
const OTHER = 'https://res.cloudinary.com/demo/image/upload/qa.png';

async function withEnv(
  vars: Record<string, string | undefined>,
  run: () => void | Promise<void>,
): Promise<void> {
  const previous = new Map<string, string | undefined>();
  for (const [name, value] of Object.entries(vars)) {
    previous.set(name, process.env[name]);
    if (value === undefined) {
      delete process.env[name];
    } else {
      process.env[name] = value;
    }
  }
  try {
    await run();
  } finally {
    for (const [name, value] of previous) {
      if (value === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = value;
      }
    }
  }
}

describe('protection bypass header', () => {
  it('attaches only for the same allowed origin when the secret is set', async () => {
    await withEnv({ VERCEL_AUTOMATION_BYPASS_SECRET: SECRET }, () => {
      expect(shouldAttachProtectionBypass(`${STAGING}/healthz`, STAGING)).toBe(
        true,
      );
      expect(
        protectionBypassHeadersFor(`${STAGING}/healthz`, STAGING)[
          PROTECTION_BYPASS_HEADER
        ],
      ).toBe(SECRET);
      expect(shouldAttachProtectionBypass(OTHER, STAGING)).toBe(false);
      expect(
        protectionBypassHeadersFor(OTHER, STAGING)[PROTECTION_BYPASS_HEADER],
      ).toBeUndefined();
    });
  });

  it('never attaches when the secret is unset', async () => {
    await withEnv({ VERCEL_AUTOMATION_BYPASS_SECRET: undefined }, () => {
      expect(shouldAttachProtectionBypass(`${STAGING}/healthz`, STAGING)).toBe(
        false,
      );
      expect(
        protectionBypassHeadersFor(`${STAGING}/healthz`, STAGING)[
          PROTECTION_BYPASS_HEADER
        ],
      ).toBeUndefined();
    });
  });

  it('strips a caller-supplied bypass header on another origin', async () => {
    await withEnv({ VERCEL_AUTOMATION_BYPASS_SECRET: SECRET }, () => {
      const headers = protectionBypassHeadersFor(OTHER, STAGING, {
        [PROTECTION_BYPASS_HEADER]: SECRET,
        accept: 'image/png',
      });
      expect(headers[PROTECTION_BYPASS_HEADER]).toBeUndefined();
      expect(headers.accept).toBe('image/png');
    });
  });

  it('wraps APIRequestContext so only the staging origin gets the header', async () => {
    await withEnv({ VERCEL_AUTOMATION_BYPASS_SECRET: SECRET }, async () => {
      const calls: {
        url: string;
        headers: Record<string, string>;
        maxRedirects: number | undefined;
      }[] = [];
      const fake = {
        fetch(
          url: string,
          options?: {
            headers?: Record<string, string>;
            maxRedirects?: number;
          },
        ) {
          calls.push({
            url,
            headers: { ...(options?.headers ?? {}) },
            maxRedirects: options?.maxRedirects,
          });
          return Promise.resolve({
            status: () => 200,
            headers: () => ({}),
            dispose: async () => undefined,
          });
        },
      };
      const wrapped = wrapRequestContext(fake as never, STAGING);
      await wrapped.get('/healthz');
      await wrapped.get(OTHER);
      expect(calls[0]?.headers[PROTECTION_BYPASS_HEADER]).toBe(SECRET);
      expect(calls[0]?.maxRedirects).toBe(0);
      expect(calls[1]?.headers[PROTECTION_BYPASS_HEADER]).toBeUndefined();
      expect(calls[1]?.maxRedirects).toBe(0);
    });
  });

  it('does not send the bypass header on an API 302 hop to another origin', async () => {
    await withEnv({ VERCEL_AUTOMATION_BYPASS_SECRET: SECRET }, async () => {
      const calls: { url: string; headers: Record<string, string> }[] = [];
      const fake = {
        fetch(url: string, options?: { headers?: Record<string, string> }) {
          calls.push({ url, headers: { ...(options?.headers ?? {}) } });
          if (String(url).includes('/redirect')) {
            return Promise.resolve({
              status: () => 302,
              headers: () => ({ location: OTHER }),
              dispose: async () => undefined,
            });
          }
          return Promise.resolve({
            status: () => 200,
            headers: () => ({}),
            dispose: async () => undefined,
          });
        },
      };
      const wrapped = wrapRequestContext(fake as never, STAGING);
      const response = await wrapped.get(`${STAGING}/redirect`);
      expect(calls[0]?.headers[PROTECTION_BYPASS_HEADER]).toBe(SECRET);
      expect(calls[1]?.url).toBe(OTHER);
      expect(calls[1]?.headers[PROTECTION_BYPASS_HEADER]).toBeUndefined();
      expect(response.status()).toBe(200);
    });
  });

  it('rewrites 301/302 POST and 303 to GET and keeps 307/308', () => {
    const withBody = {
      data: { ok: true },
      headers: {
        'content-type': 'application/json',
        accept: 'application/json',
      },
    };
    const post302 = redirectHopMethodAndBody(302, 'POST', withBody);
    expect(post302.method).toBe('GET');
    expect(post302.options.data).toBeUndefined();
    expect(post302.options.headers?.['content-type']).toBeUndefined();
    expect(post302.options.headers?.accept).toBe('application/json');
    expect(redirectHopMethodAndBody(301, 'POST', withBody).method).toBe('GET');
    expect(redirectHopMethodAndBody(303, 'PUT', withBody).method).toBe('GET');
    expect(redirectHopMethodAndBody(303, 'HEAD', withBody).method).toBe('HEAD');
    const keep307 = redirectHopMethodAndBody(307, 'POST', withBody);
    expect(keep307.method).toBe('POST');
    expect(keep307.options.data).toEqual({ ok: true });
    expect(redirectHopMethodAndBody(308, 'PUT', withBody).method).toBe('PUT');
    expect(DEFAULT_MAX_REDIRECTS).toBe(20);
  });
});
