// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { APIRequestContext, APIResponse } from '@playwright/test';

export const CAPTURED_MAIL_PATH = '/api/email/captured';
export const MAIL_CAPTURE_HEADER = 'x-mail-capture-secret';

export function mailCaptureSecret(): string {
  return (process.env.MAIL_CAPTURE_SECRET ?? '').trim();
}

export async function getCapturedMail(
  request: APIRequestContext,
  to: string,
): Promise<APIResponse> {
  return request.get(`${CAPTURED_MAIL_PATH}?to=${encodeURIComponent(to)}`, {
    headers: { [MAIL_CAPTURE_HEADER]: mailCaptureSecret() },
  });
}
