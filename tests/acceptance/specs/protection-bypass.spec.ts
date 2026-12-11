// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import http from 'node:http';
import { expect, test } from '../support/fixtures';
import {
  PROTECTION_BYPASS_HEADER,
  protectionBypassHeadersFor,
  protectionBypassSecret,
  wrapRequestContext,
} from '../support/protection-bypass';

interface LocalOrigin {
  readonly origin: string;
  readonly headerValues: string[];
  readonly close: () => Promise<void>;
}

function listenLocalOrigin(): Promise<LocalOrigin> {
  const headerValues: string[] = [];
  const server = http.createServer((req, res) => {
    const value = req.headers[PROTECTION_BYPASS_HEADER];
    if (typeof value === 'string' && value.length > 0) {
      headerValues.push(value);
    } else if (Array.isArray(value)) {
      headerValues.push(...value.filter((item) => item.length > 0));
    }
    res.writeHead(200, { 'content-type': 'text/plain' });
    res.end('ok');
  });
  return new Promise((resolve, reject) => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (address === null || typeof address === 'string') {
        reject(new Error('expected a TCP port'));
        return;
      }
      resolve({
        origin: `http://127.0.0.1:${address.port}`,
        headerValues,
        close: () =>
          new Promise((closeResolve, closeReject) => {
            server.close((error) => {
              if (error) {
                closeReject(error);
                return;
              }
              closeResolve();
            });
          }),
      });
    });
  });
}

test.describe('protection-bypass header scope', { tag: ['@public'] }, () => {
  test('a request to another origin does not carry x-vercel-protection-bypass', async ({
    request,
    page,
    context,
  }) => {
    const local = await listenLocalOrigin();
    const captured: string[] = [];
    try {
      await context.route(`${local.origin}/**`, async (route) => {
        const header = route.request().headers()[PROTECTION_BYPASS_HEADER];
        if (header !== undefined && header.length > 0) {
          captured.push(header);
        }
        await route.fulfill({ status: 200, body: 'ok' });
      });
      await request.get(`${local.origin}/from-request`);
      await page.goto(`${local.origin}/from-page`);
      expect(captured, 'route stub saw the bypass header').toEqual([]);
      expect(
        local.headerValues,
        'other origin received the bypass header',
      ).toEqual([]);
    } finally {
      await local.close();
    }
  });

  test('the staging origin gets the bypass header when the secret is set', async ({
    request,
    baseURL,
  }) => {
    const secret = protectionBypassSecret();
    test.skip(secret.length === 0, 'VERCEL_AUTOMATION_BYPASS_SECRET is unset');
    const origin = baseURL ?? '';
    const recorded: Record<string, string>[] = [];
    const fake = {
      get(url: string, options?: { headers?: Record<string, string> }) {
        recorded.push({ ...(options?.headers ?? {}) });
        return request.get(url, options);
      },
    };
    const wrapped = wrapRequestContext(fake as never, origin);
    await wrapped.get('/healthz');
    expect(recorded[0]?.[PROTECTION_BYPASS_HEADER]).toBe(secret);
    expect(
      protectionBypassHeadersFor(`${origin}/healthz`, origin)[
        PROTECTION_BYPASS_HEADER
      ],
    ).toBe(secret);
  });
});
