// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import {
  E2E_SECRET_NAMES,
  maskE2eSecrets,
  secretMaskForms,
} from '../../../scripts/mask-e2e-secrets.mjs';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..',
);

describe('mask-e2e-secrets', () => {
  it('emits add-mask lines for exact, URL-encoded, and base64 forms', () => {
    const email = 'qa+talent@example.com';
    const otp = '246801';
    const lines = maskE2eSecrets({
      PRIVY_TEST_TALENT_EMAIL: email,
      PRIVY_TEST_TALENT_OTP: otp,
    });
    expect(E2E_SECRET_NAMES).toContain('PRIVY_TEST_TALENT_EMAIL');
    expect(secretMaskForms(email)).toEqual([
      email,
      encodeURIComponent(email),
      Buffer.from(email, 'utf8').toString('base64'),
    ]);
    for (const form of secretMaskForms(email)) {
      expect(lines).toContain(`::add-mask::${form}`);
    }
    for (const form of secretMaskForms(otp)) {
      expect(lines).toContain(`::add-mask::${form}`);
    }
    expect(lines.every((line) => line.startsWith('::add-mask::'))).toBe(true);
  });

  it('prints only add-mask lines and never the raw names with values', () => {
    const otp = '135790';
    const result = spawnSync(
      process.execPath,
      [path.join(repoRoot, 'scripts/mask-e2e-secrets.mjs')],
      {
        encoding: 'utf8',
        env: { ...process.env, PRIVY_TEST_OTP: otp },
      },
    );
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    expect(result.stdout).toContain(`::add-mask::${otp}\n`);
    expect(result.stdout).not.toMatch(/PRIVY_TEST_OTP=/);
  });
});
