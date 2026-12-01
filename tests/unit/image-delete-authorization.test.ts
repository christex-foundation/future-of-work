import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as ImageUploadModule from '@/lib/image-upload';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.VERCEL;
});

const state = vi.hoisted(() => ({
  bountyDescription: '',
  grantDescription: '',
  grantReferences: [] as ReadonlyArray<{
    readonly applicationUserId: string;
    readonly sponsorId: string;
  }>,
  deleteImage: vi.fn(async () => true),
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

vi.mock('@/prisma', () => ({
  prisma: {
    user: {
      findUnique: async () => ({
        photo: null,
        currentSponsorId: 'sponsor-1',
        currentSponsor: { logo: null },
        UserSponsors: [{ sponsorId: 'sponsor-1', role: 'ADMIN' }],
      }),
    },
    bounties: {
      findFirst: async ({
        where,
      }: {
        readonly where: { readonly description: { readonly contains: string } };
      }) => {
        if (state.bountyDescription.includes(where.description.contains)) {
          return { id: 'bounty-1', title: 'Public bounty' };
        }
        return null;
      },
    },
    grants: {
      findFirst: async ({
        where,
      }: {
        readonly where: {
          readonly OR: ReadonlyArray<{
            readonly description?: { readonly contains: string };
            readonly shortDescription?: { readonly contains: string };
          }>;
        };
      }) => {
        const needle = where.OR[0]?.description?.contains;
        if (needle && state.grantDescription.includes(needle)) {
          return { id: 'grant-1' };
        }
        return null;
      },
    },
    $queryRaw: async () => state.grantReferences,
  },
}));

vi.mock('@/lib/image-upload', async () => {
  const actual = await vi.importActual<typeof ImageUploadModule>(
    '@/lib/image-upload',
  );
  return {
    ...actual,
    deleteImage: state.deleteImage,
  };
});

import { UPLOAD_CONFIGS } from '@/lib/image-upload';

import { DELETE } from '@/app/api/image/delete/route';

function deleteRequest(publicId: string, source: string): NextRequest {
  return new NextRequest('http://localhost/api/image/delete', {
    method: 'DELETE',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ publicId, source }),
  });
}

describe('DELETE /api/image/delete', () => {
  beforeEach(() => {
    state.bountyDescription = '';
    state.grantDescription = '';
    state.grantReferences = [];
    state.deleteImage.mockClear();
  });

  it('refuses a profile photo when the source is a grant folder', async () => {
    const response = await DELETE(
      deleteRequest(
        `${UPLOAD_CONFIGS.user.folder}/victim`,
        'grant-event-pictures',
      ),
    );

    expect(response.status).toBe(400);
    expect(state.deleteImage).not.toHaveBeenCalled();
  });

  it('refuses a grant receipt that belongs to someone else', async () => {
    state.grantReferences = [
      { applicationUserId: 'user-2', sponsorId: 'sponsor-2' },
    ];

    const response = await DELETE(
      deleteRequest(
        `${UPLOAD_CONFIGS['grant-event-receipts'].folder}/receipt`,
        'grant-event-receipts',
      ),
    );

    expect(response.status).toBe(403);
    expect(state.deleteImage).not.toHaveBeenCalled();
  });

  it('deletes a grant picture the caller uploaded', async () => {
    state.grantReferences = [
      { applicationUserId: 'user-1', sponsorId: 'sponsor-2' },
    ];

    const response = await DELETE(
      deleteRequest(
        `${UPLOAD_CONFIGS['grant-event-pictures'].folder}/mine`,
        'grant-event-pictures',
      ),
    );

    expect(response.status).toBe(200);
    expect(state.deleteImage).toHaveBeenCalledWith(
      `${UPLOAD_CONFIGS['grant-event-pictures'].folder}/mine`,
    );
  });

  it('refuses a description image that is still used by a grant', async () => {
    const publicId = `${UPLOAD_CONFIGS.description.folder}/grant-pic`;
    state.grantDescription = `See https://res.cloudinary.com/demo/image/upload/${publicId}.png`;

    const response = await DELETE(deleteRequest(publicId, 'description'));

    expect(response.status).toBe(409);
    expect(state.deleteImage).not.toHaveBeenCalled();
  });

  it('refuses a description image whose public id contains an underscore', async () => {
    const publicId = `${UPLOAD_CONFIGS.description.folder}/my_photo`;
    state.bountyDescription = publicId;

    const response = await DELETE(deleteRequest(publicId, 'description'));

    expect(response.status).toBe(409);
    expect(state.deleteImage).not.toHaveBeenCalled();
  });
});
