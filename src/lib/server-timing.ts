// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

/**
 * Sets `Server-Timing: total;dur=<ms>` from handler start.
 */
export const withServerTiming = <TArgs extends unknown[]>(
  handler: (...args: TArgs) => Promise<Response>,
): ((...args: TArgs) => Promise<Response>) => {
  return async (...args: TArgs): Promise<Response> => {
    const startedAt = performance.now();
    const response = await handler(...args);
    response.headers.set(
      'Server-Timing',
      `total;dur=${Math.round(performance.now() - startedAt)}`,
    );
    return response;
  };
};
