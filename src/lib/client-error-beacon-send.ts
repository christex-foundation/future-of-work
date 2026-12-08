// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

import type { ClientErrorKind, ClientErrorReport } from './client-error-report';
import {
  CLIENT_ERROR_MAX_BYTES,
  CLIENT_ERROR_MESSAGE_MAX,
  CLIENT_ERROR_NAME_MAX,
  CLIENT_ERROR_PATH,
  CLIENT_ERROR_STACK_MAX,
} from './client-error-report';

function clip(value: string, max: number): string {
  return value.length <= max ? value : value.slice(0, max);
}

function asReport(kind: ClientErrorKind, reason: unknown): ClientErrorReport {
  if (reason instanceof Error) {
    return {
      kind,
      name: clip(reason.name || 'Error', CLIENT_ERROR_NAME_MAX),
      message: clip(reason.message || 'Error', CLIENT_ERROR_MESSAGE_MAX),
      stack:
        typeof reason.stack === 'string'
          ? clip(reason.stack, CLIENT_ERROR_STACK_MAX)
          : undefined,
    };
  }
  return {
    kind,
    name: 'Error',
    message: clip(String(reason), CLIENT_ERROR_MESSAGE_MAX),
    stack: undefined,
  };
}

export function postClientError(kind: ClientErrorKind, reason: unknown): void {
  const report = asReport(kind, reason);
  const body = JSON.stringify(report);
  if (body.length > CLIENT_ERROR_MAX_BYTES) {
    return;
  }
  const blob = new Blob([body], { type: 'application/json' });
  try {
    if (typeof navigator.sendBeacon === 'function') {
      if (navigator.sendBeacon(CLIENT_ERROR_PATH, blob)) {
        return;
      }
    }
  } catch {}
  if (typeof fetch !== 'function') {
    return;
  }
  void fetch(CLIENT_ERROR_PATH, {
    method: 'POST',
    body,
    headers: { 'content-type': 'application/json' },
    keepalive: true,
    credentials: 'same-origin',
  }).catch(() => undefined);
}
