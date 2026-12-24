// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { afterEach, describe, expect, it } from 'vitest';

import {
  DEFAULT_OPENROUTER_MODEL,
  FALLBACK_OPENROUTER_MODEL,
  getOpenRouterFallbackModel,
  getOpenRouterModel,
} from './openrouter-model';

const ORIGINAL_MODEL = process.env.OPENROUTER_MODEL;
const ORIGINAL_FALLBACK = process.env.OPENROUTER_FALLBACK_MODEL;

afterEach(() => {
  if (ORIGINAL_MODEL === undefined) {
    delete process.env.OPENROUTER_MODEL;
  } else {
    process.env.OPENROUTER_MODEL = ORIGINAL_MODEL;
  }
  if (ORIGINAL_FALLBACK === undefined) {
    delete process.env.OPENROUTER_FALLBACK_MODEL;
  } else {
    process.env.OPENROUTER_FALLBACK_MODEL = ORIGINAL_FALLBACK;
  }
});

describe('getOpenRouterModel', () => {
  it('[AC:#242/I242-8] defaults to a currently served Gemini Flash Lite id', () => {
    delete process.env.OPENROUTER_MODEL;

    expect(getOpenRouterModel()).toBe(DEFAULT_OPENROUTER_MODEL);
    expect(DEFAULT_OPENROUTER_MODEL).toBe('google/gemini-2.5-flash-lite');
    expect(DEFAULT_OPENROUTER_MODEL).not.toBe('google/gemini-2.5-flash');
  });

  it('[AC:#242/I242-8] uses OPENROUTER_MODEL when set', () => {
    process.env.OPENROUTER_MODEL = 'openai/gpt-4o-mini';

    expect(getOpenRouterModel()).toBe('openai/gpt-4o-mini');
  });

  it('ignores a blank OPENROUTER_MODEL override', () => {
    process.env.OPENROUTER_MODEL = '  ';

    expect(getOpenRouterModel()).toBe(DEFAULT_OPENROUTER_MODEL);
  });
});

describe('getOpenRouterFallbackModel', () => {
  it('defaults to a currently served low-cost model', () => {
    delete process.env.OPENROUTER_FALLBACK_MODEL;

    expect(getOpenRouterFallbackModel()).toBe(FALLBACK_OPENROUTER_MODEL);
    expect(FALLBACK_OPENROUTER_MODEL).toBe('openai/gpt-4o-mini');
  });

  it('uses OPENROUTER_FALLBACK_MODEL when set', () => {
    process.env.OPENROUTER_FALLBACK_MODEL = 'openai/gpt-4.1-mini';

    expect(getOpenRouterFallbackModel()).toBe('openai/gpt-4.1-mini');
  });
});
