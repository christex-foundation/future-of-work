// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SOURCE_REPO_URL, sourceHref } from './source-url';

describe('sourceHref', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('falls back to the repository URL when GIT_SHA is empty', () => {
    vi.stubEnv('GIT_SHA', '');

    expect(sourceHref()).toBe(SOURCE_REPO_URL);
  });

  it('points at the running commit when GIT_SHA is set', () => {
    vi.stubEnv('GIT_SHA', 'abc123def');

    expect(sourceHref()).toBe(`${SOURCE_REPO_URL}/tree/abc123def`);
  });
});
