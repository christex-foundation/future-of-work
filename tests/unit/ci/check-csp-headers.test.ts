// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..',
);
const script = path.join(repoRoot, 'scripts/ci/check-csp-headers.mjs');

const ENFORCED =
  "frame-ancestors 'self'; base-uri 'self'; object-src 'none'; form-action 'self';";
const REPORT_ONLY =
  "default-src 'self'; script-src 'self' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data: https://res.cloudinary.com https://*.googleusercontent.com; connect-src 'self' blob: https://auth.privy.io https://*.rpc.privy.systems https://api.mainnet-beta.solana.com https://api.devnet.solana.com https://api.testnet.solana.com https://us.i.posthog.com https://app.posthog.com https://verify.walletconnect.com https://verify.walletconnect.org https://res.cloudinary.com https://api.cloudinary.com; media-src 'self' blob: data: https://res.cloudinary.com; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; child-src 'self' https://auth.privy.io https://verify.walletconnect.com https://verify.walletconnect.org; frame-src 'self' https://auth.privy.io https://verify.walletconnect.com https://verify.walletconnect.org https://www.youtube.com https://challenges.cloudflare.com https://res.cloudinary.com; frame-ancestors 'self'; worker-src 'self'; manifest-src 'self'; upgrade-insecure-requests;";

interface CheckerResult {
  readonly status: number;
  readonly stdout: string;
  readonly stderr: string;
}

const dump = (enforced: string, reportOnly: string): string =>
  [
    'HTTP/1.1 404 Not Found',
    `Content-Security-Policy: ${enforced}`,
    `Content-Security-Policy-Report-Only: ${reportOnly}`,
    '',
  ].join('\n');

const runChecker = (input: string): CheckerResult => {
  const result = spawnSync(process.execPath, [script, '--stdin'], {
    encoding: 'utf8',
    input,
  });
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
};

describe('check-csp-headers', () => {
  it('accepts the production dual-header shape', () => {
    const result = runChecker(dump(ENFORCED, REPORT_ONLY));
    expect(result.stdout).toBe('OK\n');
    expect(result.status).toBe(0);
  });

  it('fails when the enforced header includes script-src', () => {
    const result = runChecker(
      dump(`${ENFORCED} script-src 'self';`, REPORT_ONLY),
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('script-src');
  });

  it('fails when Report-Only is missing', () => {
    const result = runChecker(
      [
        'HTTP/1.1 404 Not Found',
        `Content-Security-Policy: ${ENFORCED}`,
        '',
      ].join('\n'),
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      'missing Content-Security-Policy-Report-Only',
    );
  });

  it('fails when Report-Only has no script-src', () => {
    const result = runChecker(
      dump(ENFORCED, REPORT_ONLY.replace(/script-src [^;]+; /, '')),
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('script-src');
  });

  it('fails when Report-Only script-src includes a hash', () => {
    const result = runChecker(
      dump(
        ENFORCED,
        REPORT_ONLY.replace(
          "script-src 'self' https://challenges.cloudflare.com",
          "script-src 'self' 'sha256-abcdefghijklmnopqrstuvwxyz0123456789+/='",
        ),
      ),
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('hashes');
  });

  it('fails when an extra enforced directive is present', () => {
    const result = runChecker(
      dump(`default-src 'self'; ${ENFORCED}`, REPORT_ONLY),
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('enforced CSP');
  });
});
