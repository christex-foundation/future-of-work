// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Harness guards. Production denylist beats allowlist. Non-https refused
// except localhost.
import { expect, test } from '../support/fixtures';
import { assertAllowedHost, DEFAULT_BASE_URL } from '../support/env';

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

test.describe('host guards', { tag: ['@public'] }, () => {
  test('the develop host is allowed', () => {
    expect(() => assertAllowedHost(DEFAULT_BASE_URL)).not.toThrow();
  });

  test('a production host is refused even when listed in E2E_ALLOW_HOSTS', () => {
    withEnv(
      {
        PRODUCTION_HOST: 'preview.example',
        E2E_ALLOW_HOSTS: 'preview.example',
      },
      () => {
        expect(() => assertAllowedHost('https://preview.example')).toThrow(
          /PRODUCTION_HOST/,
        );
      },
    );
  });

  test('a non-https origin that is not localhost is refused', () => {
    withEnv({ E2E_ALLOW_HOSTS: 'staging.example' }, () => {
      expect(() => assertAllowedHost('http://staging.example')).toThrow(
        /https/,
      );
    });
  });

  test('http on localhost is allowed', () => {
    expect(() => assertAllowedHost('http://127.0.0.1:3000')).not.toThrow();
  });
});
