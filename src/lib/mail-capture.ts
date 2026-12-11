// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { timingSafeEqual } from 'node:crypto';

export const MAIL_CAPTURE_HEADER = 'x-mail-capture-secret';

export const CAPTURED_MAIL_STATUS = 'captured';

const CAPTURED_MAIL_PATH = '/api/email/captured';

export const MAIL_CAPTURE_PATH = CAPTURED_MAIL_PATH;

function trimmed(name: string): string {
  return process.env[name]?.trim() ?? '';
}

function isProductionAppEnv(): boolean {
  return trimmed('APP_ENV') === 'production';
}

function isMailCaptureFlagOn(): boolean {
  return trimmed('MAIL_CAPTURE') === 'true';
}

/**
 * Persist and the read endpoint are on only when MAIL_CAPTURE is exactly
 * `true`, a secret is set, and APP_ENV is not production.
 */
export function isMailCaptureEnabled(): boolean {
  if (isProductionAppEnv()) {
    return false;
  }
  return isMailCaptureFlagOn() && trimmed('MAIL_CAPTURE_SECRET').length > 0;
}

function secretsEqual(provided: string, expected: string): boolean {
  const left = Buffer.from(provided);
  const right = Buffer.from(expected);
  if (left.length !== right.length) {
    return false;
  }
  return timingSafeEqual(left, right);
}

function headerValue(
  header: string | readonly string[] | undefined,
): string | undefined {
  if (header === undefined) {
    return undefined;
  }
  if (typeof header === 'string') {
    return header;
  }
  return header[0];
}

/**
 * Returns true only when capture is enabled and the header matches the secret.
 */
export function authorizeMailCaptureRead(
  header: string | readonly string[] | undefined,
): boolean {
  if (!isMailCaptureEnabled()) {
    return false;
  }
  const provided = headerValue(header);
  const expected = trimmed('MAIL_CAPTURE_SECRET');
  if (provided === undefined || provided.length === 0) {
    return false;
  }
  return secretsEqual(provided, expected);
}

const HREF_RE = /href\s*=\s*["']([^"']+)["']/gi;
const URL_RE = /https?:\/\/[^\s"'<>]+/gi;

/**
 * Collects href values and bare http(s) URLs from captured body text.
 */
export function extractMailLinks(body: string): readonly string[] {
  const found: string[] = [];
  const seen = new Set<string>();
  const push = (value: string): void => {
    if (seen.has(value)) {
      return;
    }
    seen.add(value);
    found.push(value);
  };
  for (const match of body.matchAll(HREF_RE)) {
    const href = match[1];
    if (href !== undefined && href.length > 0) {
      push(href);
    }
  }
  for (const match of body.matchAll(URL_RE)) {
    const url = match[0];
    if (url !== undefined && url.length > 0) {
      push(url);
    }
  }
  return found;
}
