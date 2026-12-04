import { describe, expect, it } from 'vitest';

import { isAcceptableEmail } from '@/features/auth/utils/email';

describe('email syntax checks', () => {
  it('accepts a normal address and rejects a malformed one', () => {
    expect(isAcceptableEmail('ada@company.org')).toBe(true);
    expect(isAcceptableEmail('not-an-email')).toBe(false);
    expect(isAcceptableEmail('ada@example.com')).toBe(false);
  });
});
