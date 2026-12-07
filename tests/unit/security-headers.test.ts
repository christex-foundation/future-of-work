import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  baselineSecurityHeaders,
  type SecurityHeader,
} from '@/lib/security-headers';

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);

const PRODUCTION_CSP =
  [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://us-assets.i.posthog.com https://challenges.cloudflare.com",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data: https://res.cloudinary.com https://*.googleusercontent.com",
    "connect-src 'self' blob: https://auth.privy.io https://*.rpc.privy.systems https://api.mainnet-beta.solana.com https://api.devnet.solana.com https://api.testnet.solana.com https://us.i.posthog.com https://app.posthog.com https://internal-j.posthog.com https://us.posthog.com https://*.helius-rpc.com wss://mainnet.helius-rpc.com https://ipapi.co https://verify.walletconnect.com https://verify.walletconnect.org https://res.cloudinary.com https://api.cloudinary.com",
    "media-src 'self' blob: data: https://res.cloudinary.com",
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "child-src 'self' https://auth.privy.io https://verify.walletconnect.com https://verify.walletconnect.org https://loom.com https://www.loom.com",
    "frame-src 'self' https://auth.privy.io https://verify.walletconnect.com https://verify.walletconnect.org https://www.youtube.com https://challenges.cloudflare.com https://res.cloudinary.com https://loom.com https://www.loom.com",
    "frame-ancestors 'self'",
    "worker-src 'self'",
    "manifest-src 'self'",
    'upgrade-insecure-requests',
  ].join('; ') + ';';

function headerValue(headers: readonly SecurityHeader[], key: string): string {
  const header = headers.find((item) => item.key === key);
  expect(header, key).toBeDefined();
  return header?.value ?? '';
}

afterEach(() => {
  vi.resetModules();
  vi.unstubAllEnvs();
});

describe('baselineSecurityHeaders', () => {
  it('sends the readiness headers on the shared list', () => {
    const headers = baselineSecurityHeaders('production');

    expect(headerValue(headers, 'Strict-Transport-Security')).toBe(
      'max-age=31536000; includeSubDomains',
    );
    expect(headerValue(headers, 'X-Content-Type-Options')).toBe('nosniff');
    expect(headerValue(headers, 'Referrer-Policy')).toBe(
      'strict-origin-when-cross-origin',
    );
    expect(headerValue(headers, 'X-Frame-Options')).toBe('SAMEORIGIN');
    expect(headerValue(headers, 'Content-Security-Policy')).toBe(
      PRODUCTION_CSP,
    );
  });

  it('does not preload HSTS', () => {
    expect(
      headerValue(
        baselineSecurityHeaders('production'),
        'Strict-Transport-Security',
      ),
    ).not.toMatch(/preload/i);
  });

  it('denies camera, microphone, and geolocation and leaves YouTube features unset', () => {
    const policy = headerValue(
      baselineSecurityHeaders('production'),
      'Permissions-Policy',
    );

    expect(policy).toContain('camera=()');
    expect(policy).toContain('microphone=()');
    expect(policy).toContain('geolocation=()');
    expect(policy).toContain('payment=()');
    expect(policy).not.toContain('autoplay=');
    expect(policy).not.toContain('fullscreen=');
    expect(policy).not.toContain('encrypted-media=');
    expect(policy).not.toContain('clipboard-write=');
  });

  it('adds upgrade-insecure-requests only in production', () => {
    expect(
      headerValue(
        baselineSecurityHeaders('development'),
        'Content-Security-Policy',
      ),
    ).not.toContain('upgrade-insecure-requests');
    expect(
      headerValue(
        baselineSecurityHeaders('production'),
        'Content-Security-Policy',
      ),
    ).toContain('upgrade-insecure-requests');
  });

  it('drops removed service hosts and keeps Privy, Cloudinary, and YouTube', () => {
    const csp = headerValue(
      baselineSecurityHeaders('production'),
      'Content-Security-Policy',
    );

    expect(csp).not.toContain('earn-vibe');
    expect(csp).not.toContain('railway.app');
    expect(csp).toContain('https://auth.privy.io');
    expect(csp).toContain('https://*.rpc.privy.systems');
    expect(csp).toContain('https://res.cloudinary.com');
    expect(csp).toContain('https://api.cloudinary.com');
    expect(csp).not.toContain('google-analytics.com');
    expect(csp).not.toContain('googletagmanager.com');
    expect(csp).toContain('https://www.youtube.com');
    expect(csp).toContain('https://verify.walletconnect.com');
    expect(csp).toContain('https://challenges.cloudflare.com');
    expect(csp).not.toContain('unpkg.com');
    expect(csp).not.toContain('fonts.googleapis.com');
    expect(csp).not.toContain('fonts.gstatic.com');
    expect(csp).toContain("'unsafe-inline'");
    expect(csp).toContain("'unsafe-eval'");
  });
});

describe('next.config headers()', () => {
  it('attaches the baseline headers to every path', async () => {
    vi.stubEnv('APP_ENV', 'test');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://example.test');
    vi.stubEnv('NODE_ENV', 'production');
    vi.resetModules();

    const loaded = (await import('../../next.config')) as {
      headers?: () => Promise<
        readonly {
          readonly source: string;
          readonly headers: readonly SecurityHeader[];
        }[]
      >;
      default?: {
        headers?: () => Promise<
          readonly {
            readonly source: string;
            readonly headers: readonly SecurityHeader[];
          }[]
        >;
      };
    };
    const config = loaded.headers ? loaded : loaded.default;
    expect(config?.headers).toEqual(expect.any(Function));

    const rules = await config!.headers!();
    const baseline = rules.find((rule) => rule.source === '/:path*');
    expect(baseline?.headers).toEqual(baselineSecurityHeaders('production'));
  });

  it('keeps the policy out of a second copy in next.config.ts', () => {
    const source = readFileSync(path.join(root, 'next.config.ts'), 'utf8');
    expect(source).toContain('baselineSecurityHeaders');
    expect(source).not.toContain('earn-vibe');
    expect(source).not.toContain('Content-Security-Policy');
  });
});
