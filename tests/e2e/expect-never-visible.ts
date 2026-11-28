import type { Locator } from '@playwright/test';

/** Long enough to catch content that appears 50 ms or 300 ms after the first paint. */
export const ABSENCE_WATCH_MS = 2_000;

/**
 * Fails if `locator` is shown at any sample during `windowMs`.
 * A single `toHaveCount(0)` returns on the first empty sample and misses a later paint.
 */
export async function expectNeverVisible(
  locator: Locator,
  windowMs: number,
): Promise<void> {
  const deadline = Date.now() + windowMs;
  while (Date.now() < deadline) {
    if (await locator.first().isVisible()) {
      throw new Error(`${locator} was visible during a ${windowMs}ms watch.`);
    }
    const pause = Math.min(50, deadline - Date.now());
    if (pause <= 0) {
      return;
    }
    await locator.page().waitForTimeout(pause);
  }
}
