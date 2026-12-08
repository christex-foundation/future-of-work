// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { describe, expect, it } from 'vitest';

import {
  AUTH_SUBJECT_FIELD,
  authSubjectFor,
  authSubjectWrite,
} from '../../prisma/seed';

describe('seed login subject mapping', () => {
  it('writes a synthetic unlinked subject when the env value is unset or blank', () => {
    expect(authSubjectFor(undefined, 'qa-talent-1')).toBe('seed:qa-talent-1');
    expect(authSubjectFor('', 'qa-sponsor-alpha')).toBe(
      'seed:qa-sponsor-alpha',
    );
    expect(authSubjectFor('   ', 'qa-admin')).toBe('seed:qa-admin');
  });

  it('maps a set value onto privyDid for the matching seed user key', () => {
    const did = 'did:privy:test-0000';
    expect(authSubjectFor(did, 'qa-talent-1')).toBe(did);
    expect(authSubjectFor(`  ${did}  `, 'qa-talent-1')).toBe(did);
    expect(authSubjectWrite(did, 'qa-talent-1')).toEqual({
      [AUTH_SUBJECT_FIELD]: did,
    });
    expect(authSubjectWrite(undefined, 'qa-admin')).toEqual({
      [AUTH_SUBJECT_FIELD]: 'seed:qa-admin',
    });
  });
});
