// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

import { afterEach, describe, expect, it, vi } from 'vitest';

import { safeFetch } from '.';

describe('safeFetch', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('fetches an allowlisted https URL', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('ok'));
    vi.stubGlobal('fetch', fetchMock);
    const response = await safeFetch(
      'https://api.jup.ag/price/v3?ids=mint',
      { allowHosts: ['api.jup.ag'] },
    );
    expect(response).toBeInstanceOf(Response);
    expect(fetchMock).toHaveBeenCalledOnce();
    const [calledUrl, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(String(calledUrl)).toBe('https://api.jup.ag/price/v3?ids=mint');
    expect(init.redirect).toBe('error');
  });

  it('rejects a host that is not on allowHosts', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(
      safeFetch('https://example.invalid/x', { allowHosts: ['api.jup.ag'] }),
    ).rejects.toThrow('host is not allowed');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
