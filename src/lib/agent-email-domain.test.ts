import { describe, expect, it } from 'vitest';

import { resolveAgentEmailDomain } from './agent-email-domain';

describe('resolveAgentEmailDomain', () => {
  it('returns the trimmed host when set', (): void => {
    expect(
      resolveAgentEmailDomain('production', '  agents.christex.foundation  '),
    ).toBe('agents.christex.foundation');
  });

  it('uses the placeholder in development and test when unset', (): void => {
    expect(resolveAgentEmailDomain('development', undefined)).toBe(
      'agents.example.invalid',
    );
    expect(resolveAgentEmailDomain('test', '')).toBe('agents.example.invalid');
  });

  it.each(['production', 'staging', 'preview'] as const)(
    'throws in %s when unset',
    (appEnv): void => {
      expect(() => resolveAgentEmailDomain(appEnv, undefined)).toThrow(
        'Missing required environment variable AGENT_EMAIL_DOMAIN.',
      );
    },
  );

  it('throws when the value contains @ or a scheme', (): void => {
    expect(() =>
      resolveAgentEmailDomain('test', 'agents@example.invalid'),
    ).toThrow(/no @ and no scheme/);
    expect(() =>
      resolveAgentEmailDomain('test', 'https://agents.example.invalid'),
    ).toThrow(/no @ and no scheme/);
  });
});
