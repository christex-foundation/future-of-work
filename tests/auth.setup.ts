// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { test as setup } from '@playwright/test';
import type { Role } from './acceptance/support/env';
import { contextFor } from './acceptance/support/session';

const ROLES: readonly Role[] = ['talent', 'business', 'admin'];

for (const role of ROLES) {
  setup(`authenticate as ${role}`, async ({ browser, baseURL }) => {
    const context = await contextFor(browser, role, baseURL ?? '');
    if (context === undefined) {
      setup.skip();
      return;
    }
    await context.close();
  });
}
