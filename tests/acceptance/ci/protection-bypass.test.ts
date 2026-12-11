// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { describe, expect, it } from 'vitest';

import { DEFAULT_BASE_URL } from '../support/env';
import {
  PROTECTION_BYPASS_HEADER,
  protectionBypassHeadersFor,
  shouldAttachProtectionBypass,
  wrapRequestContext,
} from '../support/protection-bypass';

const SECRET = 'bypass-secret-value';
const STAGING = DEFAULT_BASE_URL;
const OTHER = 'https://res.cloudinary.com/demo/image/upload/qa.png';

function withEnv(
  vars: Record<string, string | undefined>,
  run: () => void,
): void {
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
    run();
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
  it('attaches only for the same allowed origin when the secret is set', () => {
    withEnv({ VERCEL_AUTOMATION_BYPASS_SECRET: SECRET }, () => {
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

  it('never attaches when the secret is unset', () => {
    withEnv({ VERCEL_AUTOMATION_BYPASS_SECRET: undefined }, () => {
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

  it('strips a caller-supplied bypass header on another origin', () => {
    withEnv({ VERCEL_AUTOMATION_BYPASS_SECRET: SECRET }, () => {
      const headers = protectionBypassHeadersFor(OTHER, STAGING, {
        [PROTECTION_BYPASS_HEADER]: SECRET,
        accept: 'image/png',
      });
      expect(headers[PROTECTION_BYPASS_HEADER]).toBeUndefined();
      expect(headers.accept).toBe('image/png');
    });
  });

  it('wraps APIRequestContext so only the staging origin gets the header', async () => {
    withEnv({ VERCEL_AUTOMATION_BYPASS_SECRET: SECRET }, () => {
      const calls: { url: string; headers: Record<string, string> }[] = [];
      const fake = {
        get(url: string, options?: { headers?: Record<string, string> }) {
          calls.push({ url, headers: { ...(options?.headers ?? {}) } });
          return Promise.resolve({ status: () => 200 });
        },
      };
      const wrapped = wrapRequestContext(fake as never, STAGING);
      void wrapped.get('/healthz');
      void wrapped.get(OTHER);
      expect(calls[0]?.headers[PROTECTION_BYPASS_HEADER]).toBe(SECRET);
      expect(calls[1]?.headers[PROTECTION_BYPASS_HEADER]).toBeUndefined();
    });
  });
});
