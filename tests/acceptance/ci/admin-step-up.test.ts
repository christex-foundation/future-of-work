// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { describe, expect, it } from 'vitest';
import {
  ADMIN_USERS_PATH,
  FORBIDDEN_HEADING,
  isFiveXx,
  LOGOUT_PATH,
  STEP_UP_HEADING,
  STEP_UP_INIT_PATH,
  STEP_UP_PATH,
  USERS_HEADING,
} from '../support/admin-step-up';

describe('admin step-up R0 contract', () => {
  it('names the R0 paths and visible copy from #323', () => {
    expect(ADMIN_USERS_PATH).toBe('/admin/users');
    expect(STEP_UP_INIT_PATH).toBe('/api/me/step-up/init');
    expect(STEP_UP_PATH).toBe('/api/me/step-up');
    expect(LOGOUT_PATH).toBe('/api/me/logout');
    expect(STEP_UP_HEADING).toBe('Enter the emailed code');
    expect(USERS_HEADING).toBe('Users');
    expect(FORBIDDEN_HEADING).toBe('You do not have access');
  });

  it('treats 5xx as never a pass', () => {
    expect(isFiveXx(500)).toBe(true);
    expect(isFiveXx(503)).toBe(true);
    expect(isFiveXx(404)).toBe(false);
    expect(isFiveXx(403)).toBe(false);
    expect(isFiveXx(200)).toBe(false);
  });
});
