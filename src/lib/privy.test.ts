// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ENV_KEYS = [
  'NEXT_PUBLIC_PRIVY_APP_ID',
  'PRIVY_APP_SECRET',
  'PRIVY_VERIFICATION_KEY',
] as const;

const original: Record<(typeof ENV_KEYS)[number], string | undefined> = {
  NEXT_PUBLIC_PRIVY_APP_ID: process.env.NEXT_PUBLIC_PRIVY_APP_ID,
  PRIVY_APP_SECRET: process.env.PRIVY_APP_SECRET,
  PRIVY_VERIFICATION_KEY: process.env.PRIVY_VERIFICATION_KEY,
};

function clearEnv(): void {
  for (const key of ENV_KEYS) {
    delete process.env[key];
  }
}

function restoreEnv(): void {
  for (const key of ENV_KEYS) {
    const value = original[key];
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
}

vi.mock('@privy-io/node', () => {
  function PrivyClient(): {
    utils: () => string;
    users: () => string;
    wallets: () => string;
  } {
    return {
      utils: () => 'utils',
      users: () => 'users',
      wallets: () => 'wallets',
    };
  }
  return { PrivyClient: vi.fn(PrivyClient) };
});

beforeEach(() => {
  vi.resetModules();
  clearEnv();
});

afterEach(() => {
  restoreEnv();
  vi.restoreAllMocks();
});

describe('getPrivy', () => {
  it('does not construct on import when env is empty', async () => {
    const { PrivyClient } = await import('@privy-io/node');
    await import('./privy');
    expect(PrivyClient).not.toHaveBeenCalled();
  });

  it('throws on first use when env is empty', async () => {
    const { getPrivy } = await import('./privy');
    expect(() => getPrivy()).toThrow(/Privy is not configured/);
  });

  it('constructs once on first use', async () => {
    process.env.NEXT_PUBLIC_PRIVY_APP_ID = 'app';
    process.env.PRIVY_APP_SECRET = 'secret';
    process.env.PRIVY_VERIFICATION_KEY = 'key';
    const { PrivyClient } = await import('@privy-io/node');
    const { getPrivy } = await import('./privy');
    expect(PrivyClient).not.toHaveBeenCalled();
    expect(getPrivy().utils()).toBe('utils');
    expect(PrivyClient).toHaveBeenCalledTimes(1);
    expect(getPrivy().users()).toBe('users');
    expect(PrivyClient).toHaveBeenCalledTimes(1);
  });

  it('omits jwtVerificationKey when the env is unset', async () => {
    process.env.NEXT_PUBLIC_PRIVY_APP_ID = 'app';
    process.env.PRIVY_APP_SECRET = 'secret';
    const { PrivyClient } = await import('@privy-io/node');
    const { getPrivy } = await import('./privy');
    getPrivy();
    expect(vi.mocked(PrivyClient).mock.calls[0]?.[0]).toEqual({
      appId: 'app',
      appSecret: 'secret',
    });
  });
});
