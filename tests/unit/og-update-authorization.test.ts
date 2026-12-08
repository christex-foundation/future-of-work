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
  sessionUserId: 'user-1',
  submission: {
    id: 'sub-1',
    userId: 'user-1',
    ogImage: null as string | null,
    link: 'https://example.com/work',
  },
  updatedOgImage: undefined as string | undefined,
  updateWhere: undefined as
    | { readonly id: string; readonly userId: string }
    | undefined,
  unfurlImage: 'https://cdn.example/real.png',
}));

vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
}));

vi.mock('@/features/auth/utils/getUserSession', () => ({
  getUserSession: async () => ({
    status: 200,
    error: null,
    data: { userId: state.sessionUserId, privyDid: 'did:test' },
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
      findFirst: async ({
        where,
      }: {
        readonly where: { readonly id: string; readonly userId: string };
      }) => {
        if (
          where.id === state.submission.id &&
          where.userId === state.submission.userId
        ) {
          return state.submission;
        }
        return null;
      },
      updateMany: async ({
        where,
        data,
      }: {
        readonly where: { readonly id: string; readonly userId: string };
        readonly data: { readonly ogImage: string };
      }) => {
        if (
          where.id !== state.submission.id ||
          where.userId !== state.submission.userId
        ) {
          return { count: 0 };
        }
        state.updateWhere = where;
        state.updatedOgImage = data.ogImage;
        return { count: 1 };
      },
    },
    poW: {
      findFirst: async () => null,
      updateMany: async () => {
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
    state.sessionUserId = 'user-1';
    state.submission = {
      id: 'sub-1',
      userId: 'user-1',
      ogImage: null,
      link: 'https://example.com/work',
    };
    state.updatedOgImage = undefined;
    state.updateWhere = undefined;
    state.unfurlImage = 'https://cdn.example/real.png';
  });

  it('stores the image from the submission link and ignores the caller url', async () => {
    const response = await POST(
      updateRequest('https://evil.example/not-the-preview.png'),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ success: true });
    expect(state.updateWhere).toEqual({ id: 'sub-1', userId: 'user-1' });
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

  it('returns 404 and writes nothing when the caller does not own the submission', async () => {
    state.sessionUserId = 'user-2';

    const response = await POST(updateRequest('https://evil.example/pwn.png'));

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({
      success: false,
      error: 'Submission not found',
    });
    expect(state.updatedOgImage).toBeUndefined();
    expect(state.updateWhere).toBeUndefined();
  });
});
