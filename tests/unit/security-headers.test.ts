import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SecurityHeader } from '@/lib/security-headers';
import {
  baselineSecurityHeaders,
  contentSecurityPolicy,
  CSP_DEAD_HOSTS,
  isMissingProductionCspHashes,
  parseCspManifest,
} from '@/lib/security-headers';

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);

const PRODUCTION_HASH = 'sha256-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';

function headerValue(headers: readonly SecurityHeader[], key: string): string {
  const header = headers.find((item) => item.key === key);
  expect(header, key).toBeDefined();
  return header?.value ?? '';
}

function scriptSrc(csp: string): string {
  return (
    csp
      .split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith('script-src')) ?? ''
  );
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
    expect(
      headers.find((item) => item.key === 'Content-Security-Policy'),
    ).toBeUndefined();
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
});

describe('contentSecurityPolicy', () => {
  it('adds upgrade-insecure-requests only in production', () => {
    expect(contentSecurityPolicy('development', [])).not.toContain(
      'upgrade-insecure-requests',
    );
    expect(contentSecurityPolicy('production', [PRODUCTION_HASH])).toContain(
      'upgrade-insecure-requests',
    );
  });

  it('keeps worker-src at self and does not loosen script-src for the worker', () => {
    const csp = contentSecurityPolicy('production', [PRODUCTION_HASH]);
    expect(csp).toMatch(/worker-src 'self'/);
    const script = scriptSrc(csp);
    expect(script).not.toMatch(/'unsafe-inline'/);
    expect(script).not.toMatch(/'unsafe-eval'/);
    expect(script).not.toMatch(/blob:/);
  });

  it('drops unsafe-inline and unsafe-eval from production script-src', () => {
    const csp = contentSecurityPolicy('production', [PRODUCTION_HASH]);
    const script = scriptSrc(csp);
    expect(script).not.toMatch(/'unsafe-inline'/);
    expect(script).not.toMatch(/'unsafe-eval'/);
    expect(script).toContain(`'${PRODUCTION_HASH}'`);
    expect(script).toContain('https://challenges.cloudflare.com');
    expect(csp).toMatch(/style-src [^;]*'unsafe-inline'/);
  });

  it('relaxes script-src only when nodeEnv is development', () => {
    const development = scriptSrc(contentSecurityPolicy('development', []));
    expect(development).toContain("'unsafe-inline'");
    expect(development).toContain("'unsafe-eval'");

    const strictCases: readonly (string | undefined)[] = [
      'production',
      '',
      undefined,
    ];
    for (const nodeEnv of strictCases) {
      const csp = contentSecurityPolicy(nodeEnv, [PRODUCTION_HASH]);
      const script = scriptSrc(csp);
      expect(script, String(nodeEnv)).not.toMatch(/'unsafe-inline'/);
      expect(script, String(nodeEnv)).not.toMatch(/'unsafe-eval'/);
      expect(script, String(nodeEnv)).toContain(`'${PRODUCTION_HASH}'`);
      if (nodeEnv !== 'production') {
        expect(csp, String(nodeEnv)).not.toContain('upgrade-insecure-requests');
      }
    }
  });

  it('fails when a listed dead host returns', () => {
    const csp = contentSecurityPolicy('production', [PRODUCTION_HASH]);
    for (const host of CSP_DEAD_HOSTS) {
      expect(csp, host).not.toContain(host);
    }
  });

  it('drops removed service hosts and keeps Privy, Cloudinary, and YouTube', () => {
    const csp = contentSecurityPolicy('production', [PRODUCTION_HASH]);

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
    expect(csp).toContain('https://app.posthog.com');
    expect(csp).toContain('https://us.i.posthog.com');
  });

  it('does not store hash constants in source', () => {
    const source = readFileSync(
      path.join(root, 'src/lib/security-headers.ts'),
      'utf8',
    );
    expect(source).not.toMatch(/sha256-[A-Za-z0-9+/=]+/);
  });
});

describe('parseCspManifest', () => {
  it('reads hashes from a build artefact', () => {
    expect(
      parseCspManifest(JSON.stringify({ hashes: [PRODUCTION_HASH] })),
    ).toEqual({ hashes: [PRODUCTION_HASH] });
  });
});

describe('isMissingProductionCspHashes', () => {
  it('is true only for production with an empty hash list', () => {
    expect(isMissingProductionCspHashes('production', [])).toBe(true);
    expect(isMissingProductionCspHashes('production', [PRODUCTION_HASH])).toBe(
      false,
    );
    expect(isMissingProductionCspHashes('development', [])).toBe(false);
    expect(isMissingProductionCspHashes('test', [])).toBe(false);
    expect(isMissingProductionCspHashes('staging', [])).toBe(false);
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
    expect(
      baseline?.headers.find((item) => item.key === 'Content-Security-Policy'),
    ).toBeUndefined();
  });

  it('keeps the policy out of a second copy in next.config.ts', () => {
    const source = readFileSync(path.join(root, 'next.config.ts'), 'utf8');
    expect(source).toContain('baselineSecurityHeaders');
    expect(source).not.toContain('earn-vibe');
    expect(source).not.toContain('Content-Security-Policy');
    expect(source).not.toContain('next-pwa');
    expect(source).not.toContain('withPWA');
  });

  it('registers the worker from a production-only public script', () => {
    const source = readFileSync(
      path.join(root, 'src/pages/_document.tsx'),
      'utf8',
    );
    expect(source).toContain('/register-sw.js');
    expect(source).toContain("process.env.NODE_ENV === 'production'");
  });
});
