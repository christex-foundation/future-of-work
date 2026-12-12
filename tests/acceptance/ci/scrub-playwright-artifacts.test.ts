// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import {
  COOKIE_NAMES,
  REDACTED,
  findGuardHits,
  guardDirs,
  isForbiddenArtifactPath,
  scrubDirs,
  secretValuesFromEnv,
} from '../../../scripts/ci/scrub-playwright-artifacts.mjs';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..',
);
const script = path.join(repoRoot, 'scripts/ci/scrub-playwright-artifacts.mjs');

const FAKE_EMAIL = 'scrubber-talent@example.com';
const FAKE_OTP = '246801';
const FAKE_COOKIE = 'fake-privy-cookie-value-scrubber';
const FAKE_ENV = 'env-secret-value-scrubber-test';
const FAKE_JWT = [
  'eyJ',
  'hbGciOiJIUzI1NiJ9',
  '.',
  'eyJ',
  'zdWIiOiJzY3J1YmJlciJ9',
  '.',
  'scrubbersig',
].join('');

const FAKE_ENV_MAP = {
  PRIVY_TEST_TALENT_EMAIL: FAKE_EMAIL,
  PRIVY_TEST_TALENT_OTP: FAKE_OTP,
  MAIL_CAPTURE_SECRET: FAKE_ENV,
};

const PY_REZIP = [
  'import os, sys, zipfile',
  'root, out = sys.argv[1], sys.argv[2]',
  'with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:',
  '    for dirpath, _, files in os.walk(root):',
  '        for name in files:',
  '            abs_path = os.path.join(dirpath, name)',
  '            z.write(abs_path, os.path.relpath(abs_path, root))',
].join('\n');

const withTempDir = (fn: (dir: string) => void): void => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pw-scrub-test-'));
  try {
    fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
};

const writeZip = (zipPath: string, entries: Record<string, string>): void => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pw-zip-'));
  try {
    for (const [name, content] of Object.entries(entries)) {
      const abs = path.join(dir, name);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, content);
    }
    const result = spawnSync('python3', ['-c', PY_REZIP, dir, zipPath], {
      encoding: 'utf8',
    });
    expect(result.status).toBe(0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
};

const plantedTrace = (): string =>
  [
    `email=${FAKE_EMAIL}`,
    `otp=${FAKE_OTP}`,
    `jwt=${FAKE_JWT}`,
    `Cookie: privy-token=${FAKE_COOKIE}`,
    `Authorization: Bearer ${FAKE_JWT}`,
    `secret=${FAKE_ENV}`,
  ].join('\n');

const plantTree = (root: string): void => {
  fs.mkdirSync(path.join(root, 'specs/j01'), { recursive: true });
  fs.mkdirSync(path.join(root, '.auth'), { recursive: true });
  writeZip(path.join(root, 'specs/j01/trace.zip'), {
    'trace.trace': plantedTrace(),
  });
  fs.writeFileSync(path.join(root, 'specs/j01/test-failed-1.png'), FAKE_EMAIL);
  fs.writeFileSync(
    path.join(root, 'specs/j01/failure-masked.png'),
    'masked-pixels',
  );
  fs.writeFileSync(
    path.join(root, '.auth/talent-host.json'),
    JSON.stringify({ cookies: [{ name: 'privy-token', value: FAKE_COOKIE }] }),
  );
  fs.writeFileSync(
    path.join(root, 'storageState.json'),
    JSON.stringify({ cookies: [{ name: 'privy-token', value: FAKE_COOKIE }] }),
  );
};

describe('scrub-playwright-artifacts', () => {
  it('builds env secret forms without listing values in the names export', () => {
    const values = secretValuesFromEnv(FAKE_ENV_MAP);
    expect(values).toContain(FAKE_EMAIL);
    expect(values).toContain(encodeURIComponent(FAKE_EMAIL));
    expect(values).toContain(
      Buffer.from(FAKE_EMAIL, 'utf8').toString('base64'),
    );
    expect(values).toContain(FAKE_OTP);
    expect(values).toContain(FAKE_ENV);
  });

  it('treats .auth and storageState paths as forbidden', () => {
    expect(isForbiddenArtifactPath('.auth/talent-host.json')).toBe(true);
    expect(isForbiddenArtifactPath('specs/.auth/x.json')).toBe(true);
    expect(isForbiddenArtifactPath('storageState.json')).toBe(true);
    expect(isForbiddenArtifactPath('specs/j01/trace.zip')).toBe(false);
  });

  it('scrubs a planted trace.zip and drops session files and unmasked screenshots', () => {
    withTempDir((root: string): void => {
      plantTree(root);
      scrubDirs([root], FAKE_ENV_MAP);
      expect(fs.existsSync(path.join(root, '.auth/talent-host.json'))).toBe(
        false,
      );
      expect(fs.existsSync(path.join(root, 'storageState.json'))).toBe(false);
      expect(
        fs.existsSync(path.join(root, 'specs/j01/test-failed-1.png')),
      ).toBe(false);
      expect(
        fs.existsSync(path.join(root, 'specs/j01/failure-masked.png')),
      ).toBe(true);
      const extracted = fs.mkdtempSync(path.join(os.tmpdir(), 'pw-out-'));
      try {
        const unzip = spawnSync(
          'python3',
          [
            '-c',
            'import zipfile, sys; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])',
            path.join(root, 'specs/j01/trace.zip'),
            extracted,
          ],
          { encoding: 'utf8' },
        );
        expect(unzip.status).toBe(0);
        const unpacked = fs.readFileSync(
          path.join(extracted, 'trace.trace'),
          'utf8',
        );
        expect(unpacked.includes(FAKE_EMAIL)).toBe(false);
        expect(unpacked.includes(FAKE_OTP)).toBe(false);
        expect(unpacked.includes(FAKE_JWT)).toBe(false);
        expect(unpacked.includes(FAKE_COOKIE)).toBe(false);
        expect(unpacked.includes(FAKE_ENV)).toBe(false);
        expect(unpacked.includes('privy-token')).toBe(false);
        expect(unpacked.includes(REDACTED)).toBe(true);
      } finally {
        fs.rmSync(extracted, { recursive: true, force: true });
      }
      expect(guardDirs([root], FAKE_ENV_MAP)).toEqual([]);
    });
  });

  it('fails the guard on an unscrubbed copy and never prints the planted values', () => {
    withTempDir((root: string): void => {
      plantTree(root);
      const findings = guardDirs([root], FAKE_ENV_MAP);
      const patterns = findings.map(
        (hit: { readonly pattern: string }) => hit.pattern,
      );
      expect(patterns).toContain('env-secret');
      expect(patterns).toContain('email');
      expect(patterns).toContain('jwt');
      expect(patterns).toContain('privy-token');
      expect(patterns).toContain('storage-state');
      expect(patterns).toContain('unmasked-screenshot');
      const result = spawnSync(process.execPath, [script, '--guard', root], {
        encoding: 'utf8',
        env: { ...process.env, ...FAKE_ENV_MAP },
      });
      expect(result.status).toBe(1);
      const output = `${result.stdout}${result.stderr}`;
      expect(output.includes(FAKE_EMAIL)).toBe(false);
      expect(output.includes(FAKE_OTP)).toBe(false);
      expect(output.includes(FAKE_JWT)).toBe(false);
      expect(output.includes(FAKE_COOKIE)).toBe(false);
      expect(output.includes(FAKE_ENV)).toBe(false);
      expect(output).toMatch(/storage-state/);
      expect(output).toMatch(/privy-token/);
    });
  });

  it('classifies leftover jwt and email hits by pattern name', () => {
    const hits = findGuardHits(
      `user=${FAKE_EMAIL} token=${FAKE_JWT}`,
      secretValuesFromEnv({}),
    );
    expect(hits).toContain('email');
    expect(hits).toContain('jwt');
    expect(COOKIE_NAMES).toContain('privy-refresh-token');
  });
});

describe('OTP tracing pause and screenshot mask wiring', () => {
  it('pauses tracing around OTP entry in the shared helper and J1', () => {
    const session = fs.readFileSync(
      path.join(repoRoot, 'tests/acceptance/support/session.ts'),
      'utf8',
    );
    expect(session).toMatch(/stopChunk/);
    expect(session).toMatch(/startChunk/);
    expect(session).toMatch(/export async function enterOtp/);
    expect(session).toMatch(/enterOtp\(page, account\.otp\)/);
    expect(session).not.toMatch(
      /locator\('\[data-slot="input-otp"\]'\)\.pressSequentially/,
    );
    const j01 = fs.readFileSync(
      path.join(repoRoot, 'tests/acceptance/specs/j01-signin-profile.spec.ts'),
      'utf8',
    );
    expect(j01).toMatch(/enterOtp\(page, account\.otp\)/);
    expect(j01).not.toMatch(/pressSequentially\(account\.otp\)/);
    const g09 = fs.readFileSync(
      path.join(repoRoot, 'tests/acceptance/specs/g09-signin.spec.ts'),
      'utf8',
    );
    expect(g09).not.toMatch(/pressSequentially/);
    expect(g09).toMatch(/talentPage|businessPage/);
  });

  it('masks OTP and email locators on failure screenshots', () => {
    const shot = fs.readFileSync(
      path.join(repoRoot, 'tests/acceptance/support/failure-screenshot.ts'),
      'utf8',
    );
    expect(shot).toMatch(/\[data-slot="input-otp"\]/);
    expect(shot).toMatch(/mask:/);
    expect(shot).toMatch(/failure-masked\.png/);
    const fixtures = fs.readFileSync(
      path.join(repoRoot, 'tests/acceptance/support/fixtures.ts'),
      'utf8',
    );
    expect(fixtures).toMatch(/captureMaskedFailureScreenshot/);
    expect(fixtures).not.toMatch(/test\.use\(/);
  });
});
