import type { NextApiRequest, NextApiResponse } from 'next';
import { describe, expect, it } from 'vitest';

import { prisma } from '@/prisma';
import { lower } from '@/utils/normalize';
import userSearch from '@/pages/api/user/search';

import { createSponsor, createUser, dbId, pagesResponse } from './helpers';

describe('case-insensitive unique keys', () => {
  it('[AC:I110-2] rejects a second email that differs only in case after lower()', async () => {
    const nonce = dbId().slice(0, 8);
    const first = await createUser({ email: `Case.User.${nonce}@Example.COM` });
    expect(first.email).toBe(`case.user.${nonce}@example.com`);

    await expect(
      prisma.user.create({
        data: {
          email: lower(`CASE.USER.${nonce}@example.com`),
          privyDid: `privy:${crypto.randomUUID()}`,
        },
      }),
    ).rejects.toThrow();
  });

  it('[AC:I110-2] rejects a username and a listing slug that differ only in case', async () => {
    const handle = `AdaLovelace${dbId().slice(0, 8)}`;
    await createUser({ username: lower(handle) });
    await expect(
      prisma.user.create({
        data: {
          email: `other-${crypto.randomUUID()}@example.com`,
          username: lower(handle),
          privyDid: `privy:${crypto.randomUUID()}`,
        },
      }),
    ).rejects.toThrow();

    const slug = `AcmeSlug${dbId().slice(0, 8)}`;
    const sponsor = await createSponsor({ slug });
    expect(sponsor.slug).toBe(lower(slug));
    await expect(
      prisma.sponsors.create({
        data: {
          name: `Other ${crypto.randomUUID()}`,
          slug: lower(slug.toUpperCase()),
          industry: 'Web3',
        },
      }),
    ).rejects.toThrow();
  });

  it('[AC:I110-2] rejects an email that is not stored lower-cased', async () => {
    await expect(
      prisma.user.create({
        data: {
          email: 'A@X.SL',
          privyDid: `privy:${crypto.randomUUID()}`,
        },
      }),
    ).rejects.toThrow();
  });

  it('[AC:I110-2] contains search finds Alice for alice', async () => {
    const user = await createUser({
      username: `alice-${crypto.randomUUID().slice(0, 8)}`,
      firstName: 'Alice',
    });

    const response = pagesResponse();
    await userSearch(
      {
        method: 'GET',
        query: { query: 'alice' },
        headers: {},
        cookies: {},
      } as unknown as NextApiRequest,
      response as unknown as NextApiResponse,
    );

    expect(response.statusCode || 200).toBe(200);
    const payload = response.body as {
      users: Array<{ id: string; firstName: string }>;
    };
    expect(payload.users.some((row) => row.id === user.id)).toBe(true);
  });
});
