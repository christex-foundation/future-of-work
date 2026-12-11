import type { NextApiResponse } from 'next';
import { NextResponse } from 'next/server';

import logger from '@/lib/server/log';
import { RATE_LIMIT_UNAVAILABLE } from '@/lib/rate-limit-unavailable';
import type { RateLimiter } from '@/lib/redis';
import { safeStringify } from '@/utils/safeStringify';

interface ApplyRateLimitOptions {
  limiter: RateLimiter;
  identifier: string;
  routeName: string;
}

interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  reset: number;
  retryAfter: number;
}

type RateLimitCheckResult =
  | { readonly allowed: true; readonly result: RateLimitResult }
  | { readonly allowed: false; readonly result: RateLimitResult }
  | { readonly allowed: false; readonly unavailable: true };

const UNKNOWN_IDENTIFIER = 'unknown';

function retryAfterSeconds(reset: number): number {
  const seconds = Math.ceil((reset - Date.now()) / 1000);
  return seconds > 0 ? seconds : 1;
}

function tooManyRequests(result: RateLimitResult): {
  readonly body: { readonly message: string; readonly retryAfter: number };
  readonly headers: Record<string, string>;
} {
  return {
    body: {
      message: 'Too many requests. Please wait before trying again.',
      retryAfter: result.retryAfter,
    },
    headers: {
      'X-RateLimit-Limit': result.limit.toString(),
      'X-RateLimit-Remaining': result.remaining.toString(),
      'X-RateLimit-Reset': Math.floor(result.reset / 1000).toString(),
      'Retry-After': result.retryAfter.toString(),
    },
  };
}

async function checkRateLimit(
  options: ApplyRateLimitOptions,
): Promise<RateLimitCheckResult> {
  const { limiter, routeName } = options;
  const identifier = options.identifier || UNKNOWN_IDENTIFIER;

  logger.info(`[RateLimiterService][${routeName}] Applying rate limit`);

  try {
    const ratelimitResult = await limiter.limit(identifier);
    logger.info(
      `[RateLimiterService][${routeName}] Rate limit check: ${safeStringify(ratelimitResult)}`,
    );

    const { success, limit, remaining, reset } = ratelimitResult;
    const retryAfter = retryAfterSeconds(reset);

    if (!success) {
      logger.warn(
        `[RateLimiterService][${routeName}] Rate limit exceeded. Details: ${safeStringify({ limit, remaining, reset, retryAfter })}`,
      );

      return {
        allowed: false,
        result: {
          success,
          limit,
          remaining,
          reset,
          retryAfter,
        },
      };
    }

    return {
      allowed: true,
      result: {
        success,
        limit,
        remaining,
        reset,
        retryAfter,
      },
    };
  } catch (error: unknown) {
    if (limiter.onUnavailable === 'allow') {
      logger.warn(
        `[RateLimiterService][${routeName}] Rate limit store unavailable. Allowing the request.`,
      );
      return {
        allowed: true,
        result: {
          success: true,
          limit: 0,
          remaining: 0,
          reset: 0,
          retryAfter: 1,
        },
      };
    }
    logger.error(
      `[RateLimiterService][${routeName}] Rate limit store error: ${safeStringify(error)}`,
    );
    return { allowed: false, unavailable: true };
  }
}

/**
 * Rate limiting function for App Router API endpoints.
 * Returns a NextResponse with appropriate headers and status if rate-limited or an error occurs.
 * @returns {Promise<NextResponse | null>} NextResponse if rate-limited/error, null if request can proceed.
 */
export async function checkAndApplyRateLimitApp(
  options: ApplyRateLimitOptions,
): Promise<NextResponse | null> {
  const checkResult = await checkRateLimit(options);

  if (!checkResult.allowed) {
    if ('unavailable' in checkResult) {
      return NextResponse.json(RATE_LIMIT_UNAVAILABLE, { status: 503 });
    }
    const { body, headers } = tooManyRequests(checkResult.result);
    return NextResponse.json(body, { status: 429, headers });
  }

  return null;
}

/**
 * Rate limiting function for Pages Router API endpoints.
 * Returns a boolean indicating whether the request should proceed.
 */
export async function checkAndApplyRateLimitPages(
  options: ApplyRateLimitOptions & { res: NextApiResponse },
): Promise<boolean> {
  const { res, ...rateLimitOptions } = options;
  const checkResult = await checkRateLimit(rateLimitOptions);

  if (!checkResult.allowed) {
    if ('unavailable' in checkResult) {
      res.status(503).json(RATE_LIMIT_UNAVAILABLE);
      return false;
    }
    const { body, headers } = tooManyRequests(checkResult.result);
    for (const [name, value] of Object.entries(headers)) {
      res.setHeader(name, value);
    }
    res.status(429).json(body);
    return false;
  }

  return true;
}
