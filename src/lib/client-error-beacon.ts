// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

import type { ClientErrorKind } from './client-error-report';

const INSTALLED = '__fowClientErrorBeacon';

type BeaconStore = typeof globalThis & Record<string, boolean | undefined>;

function report(kind: ClientErrorKind, reason: unknown): void {
  void import('./client-lazy')
    .then((mod) => {
      mod.reportClientError(kind, reason);
    })
    .catch(() => undefined);
}

function onError(event: ErrorEvent): void {
  report('error', event.error ?? event.message);
}

function onRejection(event: PromiseRejectionEvent): void {
  report('unhandledrejection', event.reason);
}

export function installClientErrorBeacon(): void {
  if (typeof window === 'undefined') {
    return;
  }
  const store = globalThis as BeaconStore;
  if (store[INSTALLED] === true) {
    return;
  }
  store[INSTALLED] = true;
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);
}
