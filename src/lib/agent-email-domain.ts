import type { AppEnv } from './env';

function isAgentEmailHost(value: string): boolean {
  return !value.includes('@') && !/^[a-z][a-z0-9+.-]*:\/\//i.test(value);
}

/**
 * Host for `agent+{userId}@{domain}`. `next.config.ts` calls this at process load. `env.ts` cannot be imported there before `NEXT_PUBLIC_SITE_URL` is injected.
 */
export function resolveAgentEmailDomain(
  appEnv: AppEnv,
  configured: string | undefined,
): string {
  const trimmed = configured?.trim();
  if (trimmed) {
    if (!isAgentEmailHost(trimmed)) {
      throw new Error(
        'AGENT_EMAIL_DOMAIN must be a host, with no @ and no scheme.',
      );
    }
    return trimmed;
  }
  if (appEnv === 'development' || appEnv === 'test') {
    return 'agents.example.invalid';
  }
  throw new Error('Missing required environment variable AGENT_EMAIL_DOMAIN.');
}
