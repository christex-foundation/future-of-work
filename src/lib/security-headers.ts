/**
 * Camera, microphone, and geolocation are denied. Kept embeds do not use them.
 * clipboard-write, autoplay, encrypted-media, and fullscreen stay at the
 * browser default for copy buttons and video embeds.
 */
export type SecurityHeader = {
  readonly key: string;
  readonly value: string;
};

export const CSP_DEAD_HOSTS = [
  'us-assets.i.posthog.com',
  'us.posthog.com',
  'internal-j.posthog.com',
  'ipapi.co',
  'helius-rpc.com',
  'loom.com',
] as const;

const PERMISSIONS_POLICY = [
  'camera=()',
  'microphone=()',
  'geolocation=()',
  'accelerometer=()',
  'ambient-light-sensor=()',
  'bluetooth=()',
  'browsing-topics=()',
  'clipboard-read=()',
  'display-capture=()',
  'gamepad=()',
  'gyroscope=()',
  'hid=()',
  'interest-cohort=()',
  'magnetometer=()',
  'midi=()',
  'payment=()',
  'screen-wake-lock=()',
  'serial=()',
  'speaker-selection=()',
  'usb=()',
  'xr-spatial-tracking=()',
].join(', ');

export type CspManifest = {
  readonly hashes: readonly string[];
};

function scriptSrc(
  nodeEnv: string | undefined,
  hashes: readonly string[],
): string {
  const parts = ["'self'"];
  if (nodeEnv === 'development') {
    parts.push("'unsafe-inline'", "'unsafe-eval'");
  } else {
    for (const hash of hashes) {
      const token = hash.startsWith('sha256-') ? hash : `sha256-${hash}`;
      parts.push(`'${token}'`);
    }
  }
  parts.push('https://challenges.cloudflare.com');
  return `script-src ${parts.join(' ')}`;
}

export function contentSecurityPolicy(
  nodeEnv: string | undefined,
  hashes: readonly string[] = [],
): string {
  const directives = [
    "default-src 'self'",
    scriptSrc(nodeEnv, hashes),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data: https://res.cloudinary.com https://*.googleusercontent.com",
    "connect-src 'self' blob: https://auth.privy.io https://*.rpc.privy.systems https://api.mainnet-beta.solana.com https://api.devnet.solana.com https://api.testnet.solana.com https://us.i.posthog.com https://app.posthog.com https://verify.walletconnect.com https://verify.walletconnect.org https://res.cloudinary.com https://api.cloudinary.com",
    "media-src 'self' blob: data: https://res.cloudinary.com",
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "child-src 'self' https://auth.privy.io https://verify.walletconnect.com https://verify.walletconnect.org",
    "frame-src 'self' https://auth.privy.io https://verify.walletconnect.com https://verify.walletconnect.org https://www.youtube.com https://challenges.cloudflare.com https://res.cloudinary.com",
    "frame-ancestors 'self'",
    "worker-src 'self'",
    "manifest-src 'self'",
  ];
  if (nodeEnv === 'production') {
    directives.push('upgrade-insecure-requests');
  }
  return `${directives.join('; ')};`;
}

export function isMissingProductionCspHashes(
  nodeEnv: string,
  hashes: readonly string[],
): boolean {
  return nodeEnv === 'production' && hashes.length === 0;
}

export function parseCspManifest(raw: string): CspManifest {
  const parsed: unknown = JSON.parse(raw);
  if (
    parsed === null ||
    typeof parsed !== 'object' ||
    !('hashes' in parsed) ||
    !Array.isArray((parsed as { hashes: unknown }).hashes)
  ) {
    return { hashes: [] };
  }
  const hashes = (parsed as { hashes: unknown[] }).hashes.filter(
    (item): item is string => typeof item === 'string' && item.length > 0,
  );
  return { hashes };
}

export function applyContentSecurityPolicy(
  headers: Headers,
  nodeEnv: string | undefined,
  hashes: readonly string[],
): void {
  headers.set(
    'Content-Security-Policy',
    contentSecurityPolicy(nodeEnv, hashes),
  );
}

export function baselineSecurityHeaders(
  nodeEnv: string,
): readonly SecurityHeader[] {
  void nodeEnv;
  return [
    {
      key: 'Strict-Transport-Security',
      value: 'max-age=31536000; includeSubDomains',
    },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: PERMISSIONS_POLICY },
    { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  ];
}
