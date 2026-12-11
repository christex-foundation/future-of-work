// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
const MIN_SECRET_BYTES = 32;

export class StepUpCookieSecretError extends Error {
  constructor() {
    super('STEP_UP_COOKIE_SECRET must be at least 32 bytes');
    this.name = 'StepUpCookieSecretError';
  }
}

export function getStepUpCookieSecret(): string {
  const secret = process.env.STEP_UP_COOKIE_SECRET;
  if (
    secret === undefined ||
    secret.length === 0 ||
    Buffer.byteLength(secret, 'utf8') < MIN_SECRET_BYTES
  ) {
    throw new StepUpCookieSecretError();
  }
  return secret;
}
