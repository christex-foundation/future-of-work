/**
 * Camera, microphone, and geolocation are denied. Kept embeds do not use them.
 * clipboard-write, autoplay, encrypted-media, and fullscreen stay at the
 * browser default for copy buttons and video embeds.
 */
export type SecurityHeader = {
  readonly key: string;
  readonly value: string;
};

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

const CONTENT_SECURITY_POLICY_DIRECTIVES = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://us-assets.i.posthog.com https://challenges.cloudflare.com",
  "style-src 'self' 'unsafe-inline' https://unpkg.com https://fonts.googleapis.com https://us.posthog.com",
  "img-src 'self' blob: data: https://res.cloudinary.com https://*.googleusercontent.com",
  "connect-src 'self' blob: https://auth.privy.io https://*.rpc.privy.systems https://api.mainnet-beta.solana.com https://api.devnet.solana.com https://api.testnet.solana.com https://us.i.posthog.com https://app.posthog.com https://internal-j.posthog.com https://us.posthog.com https://*.helius-rpc.com wss://mainnet.helius-rpc.com https://ipapi.co https://verify.walletconnect.com https://verify.walletconnect.org https://res.cloudinary.com https://api.cloudinary.com",
  "media-src 'self' blob: data: https://res.cloudinary.com",
  "font-src 'self' https://fonts.googleapis.com https://fonts.gstatic.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "child-src 'self' https://auth.privy.io https://verify.walletconnect.com https://verify.walletconnect.org https://loom.com https://www.loom.com",
  "frame-src 'self' https://auth.privy.io https://verify.walletconnect.com https://verify.walletconnect.org https://www.youtube.com https://challenges.cloudflare.com https://res.cloudinary.com https://loom.com https://www.loom.com",
  "frame-ancestors 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
] as const;

function contentSecurityPolicy(nodeEnv: string): string {
  const directives: string[] = [...CONTENT_SECURITY_POLICY_DIRECTIVES];
  if (nodeEnv === 'production') {
    directives.push('upgrade-insecure-requests');
  }
  return `${directives.join('; ')};`;
}

export function baselineSecurityHeaders(
  nodeEnv: string,
): readonly SecurityHeader[] {
  return [
    {
      key: 'Strict-Transport-Security',
      value: 'max-age=31536000; includeSubDomains',
    },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: PERMISSIONS_POLICY },
    { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
    { key: 'Content-Security-Policy', value: contentSecurityPolicy(nodeEnv) },
  ];
}
