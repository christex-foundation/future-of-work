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

function scriptSrc(nodeEnv: string | undefined): string {
  const parts = ["'self'"];
  if (nodeEnv === 'development') {
    parts.push("'unsafe-inline'", "'unsafe-eval'");
  }
  parts.push('https://challenges.cloudflare.com');
  return `script-src ${parts.join(' ')}`;
}

/**
 * Enforced CSP. Only non-script directives that cannot break hydration.
 */
export function enforcedContentSecurityPolicy(): string {
  return `${[
    "frame-ancestors 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "form-action 'self'",
  ].join('; ')};`;
}

/**
 * Full CSP, including script-src. Sent as Report-Only.
 */
export function contentSecurityPolicy(nodeEnv: string | undefined): string {
  const directives = [
    "default-src 'self'",
    scriptSrc(nodeEnv),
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

export function applyContentSecurityPolicy(
  headers: Headers,
  nodeEnv: string | undefined,
): void {
  headers.set('Content-Security-Policy', enforcedContentSecurityPolicy());
  headers.set(
    'Content-Security-Policy-Report-Only',
    contentSecurityPolicy(nodeEnv),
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
