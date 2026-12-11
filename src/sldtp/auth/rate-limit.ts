// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { stepUpInitRateLimiter } from '@/lib/ratelimit';

export async function consumeStepUpInitLimit(
  privyDid: string,
): Promise<{ readonly success: boolean }> {
  try {
    const result = await stepUpInitRateLimiter.limit(privyDid);
    return { success: result.success };
  } catch {
    return { success: false };
  }
}
