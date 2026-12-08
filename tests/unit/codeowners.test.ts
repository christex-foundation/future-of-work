// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);

describe('CODEOWNERS', () => {
  it('[AC:A11] CODEOWNERS routes security-sensitive paths to the CTO', (): void => {
    const owners = readFileSync(path.join(root, '.github/CODEOWNERS'), 'utf8');
    expect(owners).toMatch(/src\/sldtp\/auth\//);
    expect(owners).toMatch(/prisma\//);
    expect(owners).toMatch(
      /src\/(sldtp\/platform|features\/emails|pages\/api\/sponsor-dashboard\/submission\/add-payment)/,
    );
  });
});
