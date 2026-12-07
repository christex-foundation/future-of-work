// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
const originalFetch = globalThis.fetch.bind(globalThis);

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '::1', '0.0.0.0']);

const hostOf = (input: RequestInfo | URL): string => {
  const raw =
    typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.href
        : input.url;
  try {
    return new URL(raw, 'http://127.0.0.1').hostname;
  } catch {
    return '';
  }
};

globalThis.fetch = (input, init) => {
  const host = hostOf(input);
  if (LOOPBACK.has(host)) return originalFetch(input, init);
  return Promise.reject(
    new Error(`unexpected outbound fetch: ${host || String(input)}`),
  );
};
