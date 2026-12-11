// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { describe, expect, it } from 'vitest';
import type { InspectedResponse } from '../support/admin-step-up';
import { isFiveXx, isStepUpRefusal } from '../support/admin-step-up';

function inspected(
  status: number,
  body: unknown = null,
  location: string | undefined = undefined,
): InspectedResponse {
  return { status, body, location };
}

describe('admin step-up refusal', () => {
  it('accepts 401, 403, and a step-up-required body or redirect', () => {
    expect(isStepUpRefusal(inspected(401))).toBe(true);
    expect(isStepUpRefusal(inspected(403))).toBe(true);
    expect(isStepUpRefusal(inspected(403, { error: 'step_up_required' }))).toBe(
      true,
    );
    expect(
      isStepUpRefusal(inspected(409, { error: { code: 'step_up_required' } })),
    ).toBe(true);
    expect(isStepUpRefusal(inspected(302, null, '/admin/step-up'))).toBe(true);
  });

  it('rejects 5xx and a missing route', () => {
    expect(isFiveXx(500)).toBe(true);
    expect(isStepUpRefusal(inspected(500))).toBe(false);
    expect(isStepUpRefusal(inspected(404))).toBe(false);
    expect(isStepUpRefusal(inspected(200))).toBe(false);
  });
});
