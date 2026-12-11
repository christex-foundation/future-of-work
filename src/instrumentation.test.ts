// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const src = path.dirname(fileURLToPath(import.meta.url));

describe('instrumentation Edge graph', () => {
  it('loads client-ip only from a nodejs-gated module', () => {
    const instrumentation = readFileSync(
      path.join(src, 'instrumentation.ts'),
      'utf8',
    );

    expect(instrumentation).not.toMatch(/client-ip/);
    expect(instrumentation).not.toMatch(/node:net/);
    expect(instrumentation).toMatch(/process\.env\.NEXT_RUNTIME === 'nodejs'/);
    expect(instrumentation).toMatch(
      /import\(\s*'\.\/instrumentation-node'\s*\)/,
    );
  });
});
