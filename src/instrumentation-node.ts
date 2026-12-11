// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

export async function registerNodeInstrumentation(): Promise<void> {
  await loadRequestLog();
  await loadSentry();
  await loadRedisSeam();
  await loadClientIpCheck();
}

async function loadRequestLog(): Promise<void> {
  const { installNextRequestIdReader } = await import('./lib/request-context');
  const { bindNextRequestIdReader } = await import(
    './lib/request-context-next'
  );
  await bindNextRequestIdReader(installNextRequestIdReader);
}

async function loadSentry(): Promise<void> {
  const { initSentryServer } = await import('./lib/sentry-server');
  await initSentryServer();
}

async function loadRedisSeam(): Promise<void> {
  await import('./lib/redis');
}

async function loadClientIpCheck(): Promise<void> {
  const { warnIfClientIpHeadersUntrusted } = await import('./lib/client-ip');
  warnIfClientIpHeadersUntrusted();
}
