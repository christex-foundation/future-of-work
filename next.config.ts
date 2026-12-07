import { type NextConfig } from 'next';

import { resolveAgentEmailDomain } from './src/lib/agent-email-domain';
import { baselineSecurityHeaders } from './src/lib/security-headers';
import vercelConfig from './vercel.json';

type CacheClassHeaderRule = {
  source: string;
  headers: { key: string; value: string }[];
};

/**
 * Vercel and Next treat `/earn/dashboard` and `/earn/dashboard/` as
 * distinct when `skipTrailingSlashRedirect` is on. Twin the exact
 * sources so both forms get the same Cache-Control.
 */
const withTrailingSlashTwin = (source: string): readonly string[] => {
  if (source === '/' || source.endsWith('/') || source.includes('*')) {
    return [source];
  }
  return [source, `${source}/`];
};

/**
 * Cache-class header rules from vercel.json so the standalone server
 * sends the same Cache-Control as Vercel. Callers skip this list in
 * development so unhashed `/_next/static` and `/assets` URLs revalidate.
 */
const cacheClassHeaderRules = (): CacheClassHeaderRule[] =>
  vercelConfig.headers.flatMap((rule) =>
    withTrailingSlashTwin(rule.source).map((source) => ({
      source,
      headers: rule.headers.map((header) => ({
        key: header.key,
        value: header.value,
      })),
    })),
  );

const APP_ENV_VALUES = [
  'development',
  'test',
  'staging',
  'preview',
  'production',
] as const;

function readBuildAppEnv(): (typeof APP_ENV_VALUES)[number] {
  const value = process.env.APP_ENV?.trim();
  if (!value || !(APP_ENV_VALUES as readonly string[]).includes(value)) {
    throw new Error(
      value
        ? `APP_ENV must be one of: ${APP_ENV_VALUES.join(', ')}. Received "${value}".`
        : `Missing required environment variable APP_ENV. Expected one of: ${APP_ENV_VALUES.join(', ')}.`,
    );
  }
  return value as (typeof APP_ENV_VALUES)[number];
}

function resolveBuildSiteUrl(appEnv: (typeof APP_ENV_VALUES)[number]): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) {
    const withProtocol = /^https?:\/\//i.test(configured)
      ? configured
      : `https://${configured}`;
    return withProtocol.replace(/\/+$/, '');
  }
  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (appEnv !== 'production' && vercelUrl) {
    return `https://${vercelUrl}`.replace(/\/+$/, '');
  }
  throw new Error(
    'Missing required environment variable NEXT_PUBLIC_SITE_URL.',
  );
}

const buildAppEnv = readBuildAppEnv();
resolveAgentEmailDomain(buildAppEnv, process.env.AGENT_EMAIL_DOMAIN);
const buildSiteUrl = resolveBuildSiteUrl(buildAppEnv);
process.env.NEXT_PUBLIC_SITE_URL = buildSiteUrl;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const withPWA = require('next-pwa')({
  dest: 'public',
  disable: process.env.NODE_ENV === 'development',
  register: true,
  skipWaiting: true,
  runtimeCaching: [
    {
      urlPattern: /^\/docs-keep\//,
      handler: 'NetworkOnly',
      method: 'POST',
    },
    {
      urlPattern: /^\/docs-keep\//,
      handler: 'NetworkOnly',
      method: 'GET',
    },
  ],
});

const nextConfig: NextConfig = {
  output: 'standalone',
  env: {
    NEXT_PUBLIC_SITE_URL: buildSiteUrl,
    GIT_SHA:
      process.env.VERCEL_GIT_COMMIT_SHA?.trim() ||
      process.env.GIT_SHA?.trim() ||
      '',
  },
  turbopack: {
    resolveAlias: {
      '@walletconnect/logger': './src/shims/walletconnect-logger.ts',
      pino: 'pino/browser',
    },
  },
  poweredByHeader: false,
  trailingSlash: true,
  reactStrictMode: true,
  reactCompiler: false,
  images: {
    minimumCacheTTL: 86400,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
        pathname: '**',
      },
      {
        protocol: 'https',
        hostname: '*.googleusercontent.com',
        pathname: '**',
      },
    ],
    formats: ['image/avif', 'image/webp'],
  },
  experimental: {
    // turbopackFileSystemCacheForDev: true,
    optimizePackageImports: [
      '@privy-io/react-auth',
      '@privy-io/node',
      '@radix-ui/react-*',
      '@solana/*',
      '@tanstack/react-query',
      '@tiptap/*',
      'ai',
      'cmdk',
      'dayjs',
      'embla-carousel-autoplay',
      'embla-carousel-react',
      'flag-icons',
      'jotai',
      'lowlight',
      'lucide-react',
      'nprogress',
      'posthog-js',
      'react-day-picker',
      'react-hook-form',
      'react-select',
      'sonner',
      'tailwind-merge',
      'typescript-cookie',
      'vaul',
      'zod',
    ],
  },
  serverExternalPackages: ['isomorphic-dompurify', 'jsdom', 'parse5'],
  async headers() {
    const headers = [];

    headers.push({
      source: '/:path*',
      headers: [...baselineSecurityHeaders(process.env.NODE_ENV ?? '')],
    });

    if (buildAppEnv !== 'production') {
      headers.push({
        source: '/:path*',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex' }],
      });
    }

    if (process.env.NODE_ENV !== 'development') {
      for (const rule of cacheClassHeaderRules()) {
        headers.push(rule);
      }
    }

    headers.push({
      source: '/sitemap/:path*.xml',
      headers: [
        {
          key: 'Content-Type',
          value: 'application/xml; charset=UTF-8',
        },
        {
          key: 'Cache-Control',
          value:
            'public, max-age=86400, s-maxage=86400, stale-while-revalidate=86400, stale-if-error=86400',
        },
      ],
    });

    headers.push({
      source: '/',
      headers: [
        {
          key: 'Link',
          value:
            '</assets/banner/banner-mobile.avif>; rel=preload; as=image; type=image/avif; fetchpriority=high; media="(max-width: 639px)", </assets/banner/banner.avif>; rel=preload; as=image; type=image/avif; fetchpriority=high; media="(min-width: 640px)"',
        },
      ],
    });

    headers.push({
      source: '/assets/banner/:path*',
      headers: [
        {
          key: 'Cache-Control',
          value: 'public, max-age=31536000, immutable',
        },
      ],
    });

    return headers;
  },
  async redirects() {
    return [
      {
        source: '/earn/api/email/unsubscribe/:path*',
        destination: '/api/email/unsubscribe/:path*',
        permanent: true,
      },
      {
        source: '/earn/regions/:slug/all',
        destination: '/earn/opportunities/:slug',
        permanent: true,
      },
      {
        source: '/earn/regions/:slug',
        destination: '/earn/opportunities/:slug',
        permanent: true,
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: '/docs-keep/static/:path*',
        destination: 'https://us-assets.i.posthog.com/static/:path*',
      },
      {
        source: '/docs-keep/:path*',
        destination: 'https://us.i.posthog.com/:path*',
      },
      {
        source: '/api/geo/world.geojson',
        destination:
          'https://raw.githubusercontent.com/holtzy/D3-graph-gallery/master/DATA/world.geojson',
      },
      {
        source: '/cdn/coinmarketcap/:path*',
        destination: 'https://s2.coinmarketcap.com/:path*',
      },
      {
        source: '/cdn/bnbstatic/:path*',
        destination: 'https://bin.bnbstatic.com/:path*',
      },
      {
        source: '/cdn/solscan/:path*',
        destination: 'https://statics.solscan.io/:path*',
      },
      {
        source: '/cdn/coingecko/:path*',
        destination: 'https://assets.coingecko.com/:path*',
      },
      {
        source: '/cdn/github/:path*',
        destination: 'https://avatars.githubusercontent.com/:path*',
      },
      {
        source: '/cdn/phantom/:path*',
        destination: 'https://api.phantom.app/:path*',
      },
      {
        source: '/cdn/arweave/:path*',
        destination: 'https://arweave.net/:path*',
      },
      {
        source: '/cdn/ipfs-io/:path*',
        destination: 'https://ipfs.io/:path*',
      },
      {
        source: '/cdn/imagedelivery/:path*',
        destination: 'https://imagedelivery.net/:path*',
      },
    ];
  },
  skipTrailingSlashRedirect: true,
  logging: {
    // @ts-ignore — valid option, missing from Next.js type definitions
    browserToTerminal: true,
  },
};

const combinedConfig = withPWA(nextConfig);

module.exports = combinedConfig;
