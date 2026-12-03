import { describe, expect, it } from 'vitest';

interface RedirectEntry {
  readonly source: string;
  readonly destination: string;
  readonly permanent: boolean;
}

interface NextConfigModule {
  readonly redirects?: () => Promise<readonly RedirectEntry[]>;
  readonly default?: {
    readonly redirects: () => Promise<readonly RedirectEntry[]>;
  };
}

describe('removed region redirects', () => {
  it('redirects region pages to the opportunities filter', async () => {
    process.env.APP_ENV = 'test';
    process.env.NEXT_PUBLIC_SITE_URL = 'http://127.0.0.1:3000';
    const loaded = (await import('../../next.config')) as NextConfigModule;
    const nextConfig = loaded.default ?? loaded;
    if (!nextConfig.redirects) {
      throw new Error('next config redirects are missing');
    }
    const redirects = await nextConfig.redirects();

    expect(redirects).toEqual(
      expect.arrayContaining([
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
      ]),
    );
  });
});
