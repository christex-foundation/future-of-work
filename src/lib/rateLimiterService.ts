import { type NextApiResponse } from 'next';
import { NextResponse } from 'next/server';

import logger from '@/lib/logger';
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
  retryAfter?: number;
  error?: string;
}

type RateLimitCheckResult =
  | { readonly allowed: true; readonly result: RateLimitResult }
  | { readonly allowed: false; readonly result: RateLimitResult }
  | { readonly allowed: false; readonly unavailable: true }
  | { readonly allowed: false; readonly error: string };

async function checkRateLimit(
  options: ApplyRateLimitOptions,
): Promise<RateLimitCheckResult> {
  const { limiter, identifier, routeName } = options;

  if (!identifier) {
    logger.warn(
      `[RateLimiterService][${routeName}] Identifier not provided for rate limiting.`,
    );
    return {
      allowed: false,
      error: 'User identifier not available for rate limiting.',
    };
  }

  logger.info(
    `[RateLimiterService][${routeName}] Applying rate limit for identifier: "${identifier}"`,
  );

  try {
    const ratelimitResult = await limiter.limit(identifier);
    logger.info(
      `[RateLimiterService][${routeName}] Rate limit check for "${identifier}": ${safeStringify(ratelimitResult)}`,
    );

    const { success, limit, remaining, reset } = ratelimitResult;

    if (!success) {
      const retryAfter = Math.ceil((reset - Date.now()) / 1000);
      logger.warn(
        `[RateLimiterService][${routeName}] Rate limit EXCEEDED for "${identifier}". Details: ${safeStringify({ limit, remaining, reset, retryAfter })}`,
      );

      return {
        allowed: false,
        result: {
          success,
          limit,
          remaining,
          reset,
          retryAfter: retryAfter > 0 ? retryAfter : 1,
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
      },
    };
  } catch (error: unknown) {
    if (limiter.onUnavailable === 'allow') {
      logger.warn(
        `[RateLimiterService][${routeName}] Rate limit store unavailable. Allowing "${identifier}".`,
      );
      return {
        allowed: true,
        result: {
          success: true,
          limit: 0,
          remaining: 0,
          reset: 0,
        },
      };
    }
    logger.error(
      `[RateLimiterService][${routeName}] CRITICAL ERROR for "${identifier}": ${safeStringify(error)}`,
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
    if ('error' in checkResult) {
      return NextResponse.json({ message: checkResult.error }, { status: 400 });
    }
    const { limit, remaining, reset, retryAfter } = checkResult.result;
    const headers: Record<string, string> = {
      'X-RateLimit-Limit': limit.toString(),
      'X-RateLimit-Remaining': remaining.toString(),
      'X-RateLimit-Reset': Math.floor(reset / 1000).toString(),
    };
    if (retryAfter !== undefined) {
      headers['Retry-After'] = retryAfter.toString();
    }
    return NextResponse.json(
      {
        message: 'Too many requests. Please wait before trying again.',
        retryAfter,
      },
      { status: 429, headers },
    );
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
    if ('error' in checkResult) {
      res.status(400).json({ message: checkResult.error });
      return false;
    }
    const { limit, remaining, reset, retryAfter } = checkResult.result;
    res.setHeader('X-RateLimit-Limit', limit.toString());
    res.setHeader('X-RateLimit-Remaining', remaining.toString());
    res.setHeader('X-RateLimit-Reset', Math.floor(reset / 1000).toString());
    if (retryAfter !== undefined) {
      res.setHeader('Retry-After', retryAfter.toString());
    }
    res.status(429).json({
      message: 'Too many requests. Please wait before trying again.',
      retryAfter,
    });
    return false;
  }

  return true;
}
