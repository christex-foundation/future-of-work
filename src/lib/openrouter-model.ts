// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

/**
 * OpenRouter model IDs that were live on the public catalog when this
 * default was chosen. `google/gemini-2.5-flash` is retired (no provider).
 */
export const DEFAULT_OPENROUTER_MODEL = 'google/gemini-2.5-flash-lite';
export const FALLBACK_OPENROUTER_MODEL = 'openai/gpt-4o-mini';

/**
 * Primary OpenRouter model. `OPENROUTER_MODEL` overrides the catalog default.
 */
export function getOpenRouterModel(): string {
  const override = process.env.OPENROUTER_MODEL?.trim();
  if (override !== undefined && override.length > 0) {
    return override;
  }
  return DEFAULT_OPENROUTER_MODEL;
}

/**
 * Fallback when the primary model is unavailable. A distinct override
 * keeps a retired primary from also being used as the fallback.
 */
export function getOpenRouterFallbackModel(): string {
  const override = process.env.OPENROUTER_FALLBACK_MODEL?.trim();
  if (override !== undefined && override.length > 0) {
    return override;
  }
  return FALLBACK_OPENROUTER_MODEL;
}
