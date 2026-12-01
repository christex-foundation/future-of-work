import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
  process.env.CLOUDINARY_CLOUD_NAME = 'demo';
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.VERCEL;
});

const state = vi.hoisted(() => ({
  submission: {
    id: 'sub-1',
    ogImage: null as string | null,
    link: 'https://example.com/work',
  },
  updatedOgImage: undefined as string | undefined,
  unfurlImage: 'https://cdn.example/real.png',
}));

vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
}));

vi.mock('@/features/auth/utils/getUserSession', () => ({
  getUserSession: async () => ({
    status: 200,
    error: null,
    data: { userId: 'user-1', privyDid: 'did:test' },
  }),
}));

vi.mock('@/utils/safeRemoteFetch', () => ({
  isSafeRemoteUrl: async () => true,
  safeRemoteFetch: async () => new Response('ok'),
}));

vi.mock('unfurl.js', () => ({
  unfurl: async () => ({
    open_graph: { images: [{ url: state.unfurlImage }] },
  }),
}));

vi.mock('@/prisma', () => ({
  prisma: {
    submission: {
      findUnique: async () => state.submission,
      update: async ({
        data,
      }: {
        readonly data: { readonly ogImage: string };
      }) => {
        state.updatedOgImage = data.ogImage;
        return data;
      },
    },
    poW: {
      findUnique: async () => null,
      update: async () => {
        throw new Error('pow update should not run');
      },
    },
  },
}));

import { POST } from '@/app/api/og/update/route';

function updateRequest(url: string): NextRequest {
  return new NextRequest('http://localhost/api/og/update', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      type: 'submission',
      id: 'sub-1',
      url,
    }),
  });
}

describe('POST /api/og/update', () => {
  beforeEach(() => {
    state.submission = {
      id: 'sub-1',
      ogImage: null,
      link: 'https://example.com/work',
    };
    state.updatedOgImage = undefined;
    state.unfurlImage = 'https://cdn.example/real.png';
  });

  it('stores the image from the submission link and ignores the caller url', async () => {
    const response = await POST(
      updateRequest('https://evil.example/not-the-preview.png'),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ success: true });
    expect(state.updatedOgImage).toBe(
      'https://res.cloudinary.com/demo/image/fetch/https%3A%2F%2Fcdn.example%2Freal.png',
    );
    expect(state.updatedOgImage).not.toContain('evil.example');
  });

  it('does not replace an image that is already stored', async () => {
    state.submission = {
      ...state.submission,
      ogImage: 'https://res.cloudinary.com/demo/image/upload/existing.png',
    };

    const response = await POST(updateRequest('https://evil.example/pwn.png'));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      success: false,
      error: 'Image already exists',
    });
    expect(state.updatedOgImage).toBeUndefined();
  });
});
