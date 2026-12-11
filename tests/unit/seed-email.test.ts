// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { describe, expect, it } from 'vitest';

import { seedEmailFor } from '../../prisma/seed';

describe('seed login email mapping', () => {
  it('writes the example.com fallback when the env value is unset or blank', () => {
    expect(seedEmailFor(undefined, 'qa-talent-1')).toBe(
      'qa-talent-1@example.com',
    );
    expect(seedEmailFor('', 'qa-sponsor-alpha')).toBe(
      'qa-sponsor-alpha@example.com',
    );
    expect(seedEmailFor('   ', 'qa-admin')).toBe('qa-admin@example.com');
  });

  it('maps a set value onto the seed user email, trimmed and lower-cased', () => {
    expect(seedEmailFor('Talent.User@Example.COM', 'qa-talent-1')).toBe(
      'talent.user@example.com',
    );
    expect(seedEmailFor('  Business@Example.COM  ', 'qa-sponsor-alpha')).toBe(
      'business@example.com',
    );
    expect(seedEmailFor('Admin@Example.COM', 'qa-admin')).toBe(
      'admin@example.com',
    );
  });
});
