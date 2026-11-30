import { Ratelimit } from '@upstash/ratelimit';

export async function consumeStepUpInitLimit(
  privyDid: string,
): Promise<{ readonly success: boolean }> {
  try {
    const { redis } = await import('@/lib/redis');
    const limiter = new Ratelimit({
      redis,
      limiter: Ratelimit.fixedWindow(5, '15 m'),
      analytics: true,
      prefix: 'ratelimit:step_up_init',
    });
    const result = await limiter.limit(privyDid);
    return { success: result.success };
  } catch {
    return { success: false };
  }
}
