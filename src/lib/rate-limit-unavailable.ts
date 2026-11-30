export const RATE_LIMIT_UNAVAILABLE = {
  error: {
    code: 'rate_limit_unavailable',
    message: 'Service temporarily unavailable. Please try again shortly.',
  },
} as const;

export class RedisUnavailableError extends Error {
  readonly code = RATE_LIMIT_UNAVAILABLE.error.code;

  constructor() {
    super(RATE_LIMIT_UNAVAILABLE.error.message);
    this.name = 'RedisUnavailableError';
  }
}
